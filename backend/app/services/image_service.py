from __future__ import annotations

import base64
import io
from typing import Optional

from fastapi import HTTPException, status
from openai import AsyncOpenAI
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import GeneratedImage, UploadedFile
from app.services.storage_service import resolve_storage_path, save_bytes_for_user


def is_image_provider_configured() -> bool:
    settings = get_settings()
    return bool(settings.IMAGE_PROVIDER_API_KEY or settings.OPENAI_API_KEY)


def _get_image_client() -> tuple[AsyncOpenAI, str]:
    settings = get_settings()
    api_key = settings.IMAGE_PROVIDER_API_KEY or settings.OPENAI_API_KEY
    if not api_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "Image Studio provider is not configured. "
                "Set IMAGE_PROVIDER_API_KEY or OPENAI_API_KEY on the server."
            ),
        )
    client = AsyncOpenAI(
        api_key=api_key,
        base_url=settings.IMAGE_PROVIDER_BASE_URL or "https://api.openai.com/v1",
        timeout=settings.REQUEST_TIMEOUT_SECONDS,
    )
    return client, settings.IMAGE_DEFAULT_MODEL or "gpt-image-1"


async def generate_image_for_user(
    db: Session,
    user_id: str,
    prompt: str,
    operation: str = "generate",
    size: str = "1024x1024",
    style: str = "",
) -> GeneratedImage:
    client, model = _get_image_client()
    full_prompt = f"{prompt.strip()} (Style: {style})" if style else prompt.strip()

    try:
        resp = await client.images.generate(
            model=model,
            prompt=full_prompt,
            size=size,
            n=1,
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Image provider error: {exc}",
        ) from exc

    item = resp.data[0]
    if getattr(item, "b64_json", None):
        image_bytes = base64.b64decode(item.b64_json)
    elif getattr(item, "url", None):
        import httpx

        async with httpx.AsyncClient(timeout=30.0) as http:
            r = await http.get(item.url)
            r.raise_for_status()
            image_bytes = r.content
    else:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Image provider returned an empty response.",
        )

    storage_key, _ = save_bytes_for_user(user_id, "images", "generated.png", image_bytes)
    width, height = (int(x) for x in size.split("x")) if "x" in size else (1024, 1024)

    record = GeneratedImage(
        user_id=user_id,
        prompt=full_prompt,
        operation=operation,
        model=model,
        provider="openai-compatible",
        storage_key=storage_key,
        width=width,
        height=height,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return record


def transform_image_for_user(
    db: Session,
    user_id: str,
    source_file_id: str,
    operation: str,
    width: Optional[int] = None,
    height: Optional[int] = None,
) -> GeneratedImage:
    """Deterministic local image editing (resize, crop, enhance, grayscale, rotate, flip)."""
    try:
        from PIL import Image, ImageEnhance, ImageOps
    except ImportError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Pillow is not installed on this server.",
        ) from exc

    source = (
        db.query(UploadedFile)
        .filter(
            UploadedFile.id == source_file_id,
            UploadedFile.user_id == user_id,
            UploadedFile.media_type == "image",
        )
        .first()
    )
    if not source:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Source image file not found.",
        )

    source_path = resolve_storage_path(source.storage_key)
    if not source_path.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Source image binary missing from storage.",
        )

    with Image.open(source_path) as img:
        img = ImageOps.exif_transpose(img).convert("RGBA")
        if operation == "grayscale":
            img = ImageOps.grayscale(img).convert("RGBA")
        elif operation == "enhance":
            img = ImageEnhance.Contrast(img).enhance(1.18)
            img = ImageEnhance.Sharpness(img).enhance(1.25)
        elif operation == "rotate_90":
            img = img.rotate(-90, expand=True)
        elif operation == "flip_horizontal":
            img = ImageOps.mirror(img)
        elif operation == "crop_square":
            side = min(img.width, img.height)
            left = (img.width - side) // 2
            top = (img.height - side) // 2
            img = img.crop((left, top, left + side, top + side))
        elif operation == "resize":
            target_w = max(16, min(4096, width or img.width))
            target_h = max(16, min(4096, height or img.height))
            img = img.resize((target_w, target_h), Image.Resampling.LANCZOS)
        else:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unsupported transform operation '{operation}'.",
            )

        buf = io.BytesIO()
        img.save(buf, format="PNG")
        out_bytes = buf.getvalue()
        out_w, out_h = img.width, img.height

    storage_key, _ = save_bytes_for_user(user_id, "images", f"{operation}.png", out_bytes)
    record = GeneratedImage(
        user_id=user_id,
        prompt=f"Image transform: {operation}",
        operation=operation,
        model="pillow-local",
        provider="pillow",
        source_file_id=source.id,
        storage_key=storage_key,
        width=out_w,
        height=out_h,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return record


async def edit_image_for_user(
    db: Session,
    user_id: str,
    source_file_id: str,
    instruction: str,
    operation: str = "edit",
    size: str = "1024x1024",
) -> GeneratedImage:
    source = (
        db.query(UploadedFile)
        .filter(
            UploadedFile.id == source_file_id,
            UploadedFile.user_id == user_id,
            UploadedFile.media_type == "image",
        )
        .first()
    )
    if not source:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Source image file not found.",
        )

    client, model = _get_image_client()
    source_path = resolve_storage_path(source.storage_key)
    if not source_path.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Source image binary missing from storage.",
        )

    try:
        with open(source_path, "rb") as fh:
            resp = await client.images.edit(
                model=model,
                image=fh,
                prompt=instruction.strip(),
                size=size,
                n=1,
            )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Image edit provider error: {exc}",
        ) from exc

    item = resp.data[0]
    if getattr(item, "b64_json", None):
        image_bytes = base64.b64decode(item.b64_json)
    elif getattr(item, "url", None):
        import httpx

        async with httpx.AsyncClient(timeout=30.0) as http:
            r = await http.get(item.url)
            r.raise_for_status()
            image_bytes = r.content
    else:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Image edit provider returned an empty response.",
        )

    storage_key, _ = save_bytes_for_user(user_id, "images", "edited.png", image_bytes)
    width, height = (int(x) for x in size.split("x")) if "x" in size else (1024, 1024)

    record = GeneratedImage(
        user_id=user_id,
        prompt=instruction.strip(),
        operation=operation,
        model=model,
        provider="openai-compatible",
        source_file_id=source.id,
        storage_key=storage_key,
        width=width,
        height=height,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return record


def transform_image_for_user(
    db: Session,
    user_id: str,
    source_file_id: str,
    operation: str,
    width: Optional[int] = None,
    height: Optional[int] = None,
) -> GeneratedImage:
    """Deterministic local image editing (resize, crop, enhance, grayscale, rotate, flip)."""
    try:
        from PIL import Image, ImageEnhance, ImageOps
    except ImportError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Pillow is not installed on this server.",
        ) from exc

    source = (
        db.query(UploadedFile)
        .filter(
            UploadedFile.id == source_file_id,
            UploadedFile.user_id == user_id,
            UploadedFile.media_type == "image",
        )
        .first()
    )
    if not source:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Source image file not found.",
        )

    source_path = resolve_storage_path(source.storage_key)
    if not source_path.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Source image binary missing from storage.",
        )

    with Image.open(source_path) as img:
        img = ImageOps.exif_transpose(img).convert("RGBA")
        if operation == "grayscale":
            img = ImageOps.grayscale(img).convert("RGBA")
        elif operation == "enhance":
            img = ImageEnhance.Contrast(img).enhance(1.18)
            img = ImageEnhance.Sharpness(img).enhance(1.25)
        elif operation == "rotate_90":
            img = img.rotate(-90, expand=True)
        elif operation == "flip_horizontal":
            img = ImageOps.mirror(img)
        elif operation == "crop_square":
            side = min(img.width, img.height)
            left = (img.width - side) // 2
            top = (img.height - side) // 2
            img = img.crop((left, top, left + side, top + side))
        elif operation == "resize":
            target_w = max(16, min(4096, width or img.width))
            target_h = max(16, min(4096, height or img.height))
            img = img.resize((target_w, target_h), Image.Resampling.LANCZOS)
        else:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unsupported transform operation '{operation}'.",
            )

        buf = io.BytesIO()
        img.save(buf, format="PNG")
        out_bytes = buf.getvalue()
        out_w, out_h = img.width, img.height

    storage_key, _ = save_bytes_for_user(user_id, "images", f"{operation}.png", out_bytes)
    record = GeneratedImage(
        user_id=user_id,
        prompt=f"Image transform: {operation}",
        operation=operation,
        model="pillow-local",
        provider="pillow",
        source_file_id=source.id,
        storage_key=storage_key,
        width=out_w,
        height=out_h,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return record
