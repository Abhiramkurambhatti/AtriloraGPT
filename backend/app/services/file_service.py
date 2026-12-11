from __future__ import annotations

import json
import os
import uuid

from fastapi import HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import validate_filename
from app.models import Attachment, UploadedFile, User
from app.services.document_service import extract_document_text
from app.services.storage_service import EXTENSION_TO_MEDIA_TYPE, save_bytes_for_user


async def save_uploaded_file(
    db: Session, user: User, file: UploadFile
) -> Attachment:
    """Validate and store an uploaded multimodal file without executing it."""
    settings = get_settings()
    safe_name = validate_filename(file.filename or "untitled.txt")
    _, ext = os.path.splitext(safe_name.lower())
    media_type = EXTENSION_TO_MEDIA_TYPE.get(ext, "code")

    raw_bytes = await file.read()
    if len(raw_bytes) > settings.max_upload_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds the {settings.MAX_UPLOAD_SIZE_MB}MB upload limit.",
        )

    meta: dict = {"ext": ext}
    if media_type in {"image", "video", "audio"}:
        kb = len(raw_bytes) / 1024.0
        extracted_text = (
            f"[Attached {media_type}: {safe_name} ({kb:.1f} KB, "
            f"{file.content_type or 'application/octet-stream'})]"
        )
    else:
        extracted_text, meta = extract_document_text(ext, raw_bytes)

    os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
    stored_name = f"{uuid.uuid4()}_{safe_name}"
    storage_path = os.path.join(settings.UPLOAD_DIR, stored_name)
    with open(storage_path, "wb") as f:
        f.write(raw_bytes)

    storage_key, _ = save_bytes_for_user(user.id, media_type, safe_name, raw_bytes)
    db.add(
        UploadedFile(
            user_id=user.id,
            filename=safe_name,
            original_filename=file.filename or safe_name,
            media_type=media_type,
            mime_type=file.content_type or "application/octet-stream",
            size_bytes=len(raw_bytes),
            storage_provider="local",
            storage_key=storage_key,
            extracted_text=extracted_text[:40000],
            metadata_json=json.dumps(meta),
        )
    )

    attachment = Attachment(
        user_id=user.id,
        filename=safe_name,
        content_type=file.content_type or "application/octet-stream",
        size_bytes=len(raw_bytes),
        extracted_text=extracted_text[:40000],
        storage_path=storage_path,
    )
    db.add(attachment)
    db.commit()
    db.refresh(attachment)
    return attachment
