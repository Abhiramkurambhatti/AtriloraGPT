from __future__ import annotations

import json
from typing import List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.security import enforce_rate_limit
from app.db.session import get_db
from app.models import UploadedFile, User
from app.services.document_service import extract_document_text
from app.services.storage_service import (
    delete_storage_key,
    read_and_validate_upload,
    resolve_storage_path,
    save_bytes_for_user,
)

router = APIRouter(prefix="/api/media", tags=["Multimodal Files"])


class UploadedFileResponse(BaseModel):
    id: str
    filename: str
    original_filename: str
    media_type: str
    mime_type: str
    size_bytes: int
    extracted_text: str
    created_at: str

    @classmethod
    def from_orm_row(cls, row: UploadedFile) -> "UploadedFileResponse":
        return cls(
            id=row.id,
            filename=row.filename,
            original_filename=row.original_filename,
            media_type=row.media_type,
            mime_type=row.mime_type,
            size_bytes=row.size_bytes,
            extracted_text=row.extracted_text[:4000],
            created_at=row.created_at.isoformat(),
        )


@router.post(
    "/upload",
    response_model=UploadedFileResponse,
    dependencies=[Depends(enforce_rate_limit)],
)
async def upload_multimodal_file(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> UploadedFileResponse:
    safe_name, ext, media_type, raw = await read_and_validate_upload(file)
    storage_key, _ = save_bytes_for_user(current_user.id, media_type, safe_name, raw)

    extracted_text = ""
    meta: dict = {"ext": ext}
    if media_type in {"document", "spreadsheet", "code", "archive"}:
        extracted_text, meta = extract_document_text(ext, raw)

    record = UploadedFile(
        user_id=current_user.id,
        filename=safe_name,
        original_filename=file.filename or safe_name,
        media_type=media_type,
        mime_type=file.content_type or "application/octet-stream",
        size_bytes=len(raw),
        storage_provider="local",
        storage_key=storage_key,
        extracted_text=extracted_text,
        metadata_json=json.dumps(meta),
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return UploadedFileResponse.from_orm_row(record)


@router.get("/files", response_model=List[UploadedFileResponse])
def list_uploaded_files(
    media_type: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> List[UploadedFileResponse]:
    q = db.query(UploadedFile).filter(UploadedFile.user_id == current_user.id)
    if media_type:
        q = q.filter(UploadedFile.media_type == media_type)
    rows = q.order_by(UploadedFile.created_at.desc()).limit(100).all()
    return [UploadedFileResponse.from_orm_row(r) for r in rows]


@router.get("/files/{file_id}/download")
def download_uploaded_file(
    file_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> FileResponse:
    row = (
        db.query(UploadedFile)
        .filter(UploadedFile.id == file_id, UploadedFile.user_id == current_user.id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File not found.")
    path = resolve_storage_path(row.storage_key)
    if not path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File binary missing.")
    return FileResponse(path=str(path), media_type=row.mime_type, filename=row.original_filename)


@router.delete("/files/{file_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_uploaded_file(
    file_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> None:
    row = (
        db.query(UploadedFile)
        .filter(UploadedFile.id == file_id, UploadedFile.user_id == current_user.id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File not found.")
    delete_storage_key(row.storage_key)
    db.delete(row)
    db.commit()
