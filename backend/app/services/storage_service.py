from __future__ import annotations

import os
import re
import uuid
from pathlib import Path
from typing import Tuple

from fastapi import HTTPException, UploadFile, status

from app.core.config import get_settings

MEDIA_EXTENSIONS = {
    "image": {".png", ".jpg", ".jpeg", ".webp"},
    "video": {".mp4", ".mov", ".webm"},
    "audio": {".mp3", ".wav", ".m4a", ".aac", ".ogg"},
    "document": {".pdf", ".docx", ".txt", ".md"},
    "spreadsheet": {".csv", ".xlsx"},
    "code": {
        ".py", ".js", ".ts", ".tsx", ".jsx", ".java", ".c", ".cpp", ".h", ".hpp",
        ".go", ".rs", ".rb", ".php", ".html", ".css", ".scss", ".sql", ".json",
        ".yaml", ".yml", ".toml", ".sh", ".xml",
    },
    "archive": {".zip"},
}

EXTENSION_TO_MEDIA_TYPE = {
    ext: media_type
    for media_type, exts in MEDIA_EXTENSIONS.items()
    for ext in exts
}


def sanitize_and_classify_filename(filename: str) -> Tuple[str, str, str]:
    """Validate extension, sanitize basename, and return (safe_name, ext, media_type)."""
    base = os.path.basename(filename or "").strip()
    base = re.sub(r"[^A-Za-z0-9._-]", "_", base)
    if not base:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid filename.",
        )
    _, ext = os.path.splitext(base.lower())
    media_type = EXTENSION_TO_MEDIA_TYPE.get(ext)
    if not media_type:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file type '{ext or 'unknown'}'.",
        )
    return base, ext, media_type


def get_storage_root() -> Path:
    settings = get_settings()
    root = Path(settings.MEDIA_STORAGE_DIR).resolve()
    root.mkdir(parents=True, exist_ok=True)
    return root


def resolve_storage_path(storage_key: str) -> Path:
    """Safely resolve a storage_key inside MEDIA_STORAGE_DIR."""
    root = get_storage_root()
    target = (root / storage_key).resolve()
    if root not in target.parents and target != root:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid storage key.",
        )
    return target


def save_bytes_for_user(
    user_id: str,
    category: str,
    filename: str,
    content: bytes,
) -> tuple[str, Path]:
    """Persist bytes in user-scoped directory and return (storage_key, full_path)."""
    safe_base = re.sub(r"[^A-Za-z0-9._-]", "_", os.path.basename(filename)) or "file"
    key = f"{user_id}/{category}/{uuid.uuid4().hex}_{safe_base}"
    dest = resolve_storage_path(key)
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(content)
    return key, dest


async def read_and_validate_upload(file: UploadFile) -> tuple[str, str, str, bytes]:
    """Read UploadFile, enforce size limit and extension whitelist."""
    settings = get_settings()
    safe_name, ext, media_type = sanitize_and_classify_filename(file.filename or "upload")
    raw = await file.read()
    if len(raw) > settings.max_upload_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds maximum size of {settings.MAX_UPLOAD_SIZE_MB} MB.",
        )
    if len(raw) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )
    return safe_name, ext, media_type, raw


def delete_storage_key(storage_key: str) -> None:
    if not storage_key:
        return
    try:
        path = resolve_storage_path(storage_key)
        if path.exists() and path.is_file():
            path.unlink()
    except Exception:
        pass
