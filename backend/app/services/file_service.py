from __future__ import annotations

import os
import uuid

from fastapi import HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import validate_filename
from app.models import Attachment, User


async def save_uploaded_file(
    db: Session, user: User, file: UploadFile
) -> Attachment:
    """Validate and store an uploaded text/code file without executing it."""
    settings = get_settings()
    safe_name = validate_filename(file.filename or "untitled.txt")

    raw_bytes = await file.read()
    if len(raw_bytes) > settings.max_upload_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds the {settings.MAX_UPLOAD_SIZE_MB}MB upload limit.",
        )

    try:
        extracted_text = raw_bytes.decode("utf-8")
    except UnicodeDecodeError:
        try:
            extracted_text = raw_bytes.decode("latin-1")
        except Exception:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Only UTF-8 or plain-text source files are supported.",
            )

    os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
    stored_name = f"{uuid.uuid4()}_{safe_name}"
    storage_path = os.path.join(settings.UPLOAD_DIR, stored_name)
    with open(storage_path, "wb") as f:
        f.write(raw_bytes)

    attachment = Attachment(
        user_id=user.id,
        filename=safe_name,
        content_type=file.content_type or "text/plain",
        size_bytes=len(raw_bytes),
        extracted_text=extracted_text[:40000],
        storage_path=storage_path,
    )
    db.add(attachment)
    db.commit()
    db.refresh(attachment)
    return attachment
