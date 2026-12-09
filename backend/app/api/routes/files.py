from __future__ import annotations

from fastapi import APIRouter, Depends, File, UploadFile
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.security import enforce_rate_limit
from app.db.session import get_db
from app.models import User
from app.schemas.schemas import AttachmentResponse
from app.services.file_service import save_uploaded_file

router = APIRouter(prefix="/api/files", tags=["Files"])


@router.post(
    "/upload",
    response_model=AttachmentResponse,
    dependencies=[Depends(enforce_rate_limit)],
)
async def upload_file(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> AttachmentResponse:
    attachment = await save_uploaded_file(db, current_user, file)
    return AttachmentResponse.model_validate(attachment)
