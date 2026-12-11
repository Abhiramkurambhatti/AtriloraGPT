from __future__ import annotations

from typing import List, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.core.security import enforce_rate_limit
from app.db.session import get_db
from app.models import (
    BackgroundJob,
    GeneratedAudio,
    GeneratedImage,
    GeneratedVideo,
    User,
)
from app.services.audio_service import (
    convert_audio_with_ffmpeg,
    is_audio_provider_configured,
    text_to_speech_for_user,
    transcribe_audio_for_user,
)
from app.services.document_service import ask_documents_for_user
from app.services.image_service import (
    edit_image_for_user,
    generate_image_for_user,
    is_image_provider_configured,
    transform_image_for_user,
)
from app.services.storage_service import resolve_storage_path
from app.services.video_service import (
    create_video_job,
    generate_ai_video_for_user,
    is_ffmpeg_available,
    is_video_provider_configured,
    run_ffmpeg_video_job,
)

router = APIRouter(prefix="/api/studio", tags=["Multimodal Studios"])


class ImageGenerateRequest(BaseModel):
    prompt: str = Field(..., min_length=2, max_length=4000)
    operation: str = Field(default="generate", max_length=60)
    size: str = Field(default="1024x1024")
    style: str = Field(default="", max_length=100)


class ImageEditRequest(BaseModel):
    source_file_id: str
    instruction: str = Field(..., min_length=2, max_length=4000)
    operation: str = Field(default="edit", max_length=60)
    size: str = Field(default="1024x1024")


class ImageTransformRequest(BaseModel):
    source_file_id: str
    operation: str = Field(..., pattern="^(enhance|grayscale|rotate_90|flip_horizontal|crop_square|resize)$")
    width: Optional[int] = Field(default=None, ge=16, le=4096)
    height: Optional[int] = Field(default=None, ge=16, le=4096)


class VideoProcessRequest(BaseModel):
    source_file_id: str
    operation: str = Field(..., pattern="^(trim|compress|extract_audio)$")
    start_seconds: float = Field(default=0.0, ge=0.0)
    duration_seconds: float = Field(default=10.0, gt=0.0, le=600.0)


class VideoGenerateRequest(BaseModel):
    prompt: str = Field(..., min_length=2, max_length=4000)


class AudioTranscribeRequest(BaseModel):
    source_file_id: str
    language: Optional[str] = Field(default=None, max_length=16)


class AudioTTSRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=4000)
    voice: str = Field(default="alloy", max_length=40)


class AudioConvertRequest(BaseModel):
    source_file_id: str
    target_format: str = Field(default="mp3", pattern="^(mp3|wav|ogg|m4a)$")


class DocumentAskRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=5000)
    document_ids: List[str] = []
    model: Optional[str] = None


@router.get("/capabilities")
def studio_capabilities() -> dict:
    settings = get_settings()
    return {
        "llm_chat": bool(settings.OPENROUTER_API_KEY),
        "image_studio": is_image_provider_configured(),
        "video_ffmpeg": is_ffmpeg_available(),
        "video_generation": is_video_provider_configured(),
        "audio_stt_tts": is_audio_provider_configured(),
        "audio_ffmpeg": is_ffmpeg_available(),
        "document_intelligence": True,
    }


# --- Image Studio ---
@router.post("/image/generate", dependencies=[Depends(enforce_rate_limit)])
async def studio_image_generate(
    payload: ImageGenerateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    rec = await generate_image_for_user(
        db,
        current_user.id,
        prompt=payload.prompt,
        operation=payload.operation,
        size=payload.size,
        style=payload.style,
    )
    return {
        "id": rec.id,
        "prompt": rec.prompt,
        "operation": rec.operation,
        "model": rec.model,
        "width": rec.width,
        "height": rec.height,
        "created_at": rec.created_at.isoformat(),
    }


@router.post("/image/edit", dependencies=[Depends(enforce_rate_limit)])
async def studio_image_edit(
    payload: ImageEditRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    rec = await edit_image_for_user(
        db,
        current_user.id,
        source_file_id=payload.source_file_id,
        instruction=payload.instruction,
        operation=payload.operation,
        size=payload.size,
    )
    return {
        "id": rec.id,
        "prompt": rec.prompt,
        "operation": rec.operation,
        "model": rec.model,
        "source_file_id": rec.source_file_id,
        "created_at": rec.created_at.isoformat(),
    }


@router.post("/image/transform", dependencies=[Depends(enforce_rate_limit)])
def studio_image_transform(
    payload: ImageTransformRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    rec = transform_image_for_user(
        db,
        current_user.id,
        source_file_id=payload.source_file_id,
        operation=payload.operation,
        width=payload.width,
        height=payload.height,
    )
    return {
        "id": rec.id,
        "prompt": rec.prompt,
        "operation": rec.operation,
        "model": rec.model,
        "source_file_id": rec.source_file_id,
        "width": rec.width,
        "height": rec.height,
        "created_at": rec.created_at.isoformat(),
    }


@router.get("/image/history")
def studio_image_history(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list:
    rows = (
        db.query(GeneratedImage)
        .filter(GeneratedImage.user_id == current_user.id)
        .order_by(GeneratedImage.created_at.desc())
        .limit(50)
        .all()
    )
    return [
        {
            "id": r.id,
            "prompt": r.prompt,
            "operation": r.operation,
            "model": r.model,
            "source_file_id": r.source_file_id,
            "width": r.width,
            "height": r.height,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


@router.get("/image/{image_id}/file")
def studio_image_file(
    image_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> FileResponse:
    row = (
        db.query(GeneratedImage)
        .filter(GeneratedImage.id == image_id, GeneratedImage.user_id == current_user.id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Image not found.")
    path = resolve_storage_path(row.storage_key)
    if not path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Image file missing.")
    return FileResponse(path=str(path), media_type="image/png", filename=f"{row.id}.png")


# --- Video Studio ---
@router.post("/video/process", dependencies=[Depends(enforce_rate_limit)])
async def studio_video_process(
    payload: VideoProcessRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    video, job = create_video_job(
        db,
        current_user.id,
        operation=payload.operation,
        source_file_id=payload.source_file_id,
        params={
            "start_seconds": payload.start_seconds,
            "duration_seconds": payload.duration_seconds,
        },
    )
    background_tasks.add_task(run_ffmpeg_video_job, job.id)
    return {
        "video_id": video.id,
        "job_id": job.id,
        "status": job.status,
    }


@router.post("/video/generate", dependencies=[Depends(enforce_rate_limit)])
async def studio_video_generate(
    payload: VideoGenerateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    video = await generate_ai_video_for_user(db, current_user.id, payload.prompt)
    return {"id": video.id, "prompt": video.prompt, "status": video.status}


@router.get("/video/jobs/{job_id}")
def studio_video_job_status(
    job_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    job = (
        db.query(BackgroundJob)
        .filter(BackgroundJob.id == job_id, BackgroundJob.user_id == current_user.id)
        .first()
    )
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found.")
    return {
        "id": job.id,
        "job_type": job.job_type,
        "status": job.status,
        "progress": job.progress,
        "error_message": job.error_message,
        "result_json": job.result_json,
    }


@router.get("/video/history")
def studio_video_history(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list:
    rows = (
        db.query(GeneratedVideo)
        .filter(GeneratedVideo.user_id == current_user.id)
        .order_by(GeneratedVideo.created_at.desc())
        .limit(50)
        .all()
    )
    return [
        {
            "id": r.id,
            "prompt": r.prompt,
            "operation": r.operation,
            "model": r.model,
            "status": r.status,
            "has_file": bool(r.storage_key),
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


@router.get("/video/{video_id}/file")
def studio_video_file(
    video_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> FileResponse:
    row = (
        db.query(GeneratedVideo)
        .filter(GeneratedVideo.id == video_id, GeneratedVideo.user_id == current_user.id)
        .first()
    )
    if not row or not row.storage_key:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Video output not found.")
    path = resolve_storage_path(row.storage_key)
    if not path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Video file missing.")
    return FileResponse(path=str(path), filename=path.name)


# --- Audio Studio ---
@router.post("/audio/transcribe", dependencies=[Depends(enforce_rate_limit)])
async def studio_audio_transcribe(
    payload: AudioTranscribeRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    rec = await transcribe_audio_for_user(
        db, current_user.id, payload.source_file_id, payload.language
    )
    return {
        "id": rec.id,
        "operation": rec.operation,
        "transcript": rec.transcript,
        "created_at": rec.created_at.isoformat(),
    }


@router.post("/audio/tts", dependencies=[Depends(enforce_rate_limit)])
async def studio_audio_tts(
    payload: AudioTTSRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    rec = await text_to_speech_for_user(db, current_user.id, payload.text, payload.voice)
    return {
        "id": rec.id,
        "operation": rec.operation,
        "prompt": rec.prompt,
        "created_at": rec.created_at.isoformat(),
    }


@router.post("/audio/convert", dependencies=[Depends(enforce_rate_limit)])
def studio_audio_convert(
    payload: AudioConvertRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    rec = convert_audio_with_ffmpeg(
        db, current_user.id, payload.source_file_id, payload.target_format
    )
    return {
        "id": rec.id,
        "operation": rec.operation,
        "prompt": rec.prompt,
        "created_at": rec.created_at.isoformat(),
    }


@router.get("/audio/history")
def studio_audio_history(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list:
    rows = (
        db.query(GeneratedAudio)
        .filter(GeneratedAudio.user_id == current_user.id)
        .order_by(GeneratedAudio.created_at.desc())
        .limit(50)
        .all()
    )
    return [
        {
            "id": r.id,
            "prompt": r.prompt,
            "operation": r.operation,
            "model": r.model,
            "transcript": r.transcript,
            "has_file": bool(r.storage_key),
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


@router.get("/audio/{audio_id}/file")
def studio_audio_file(
    audio_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> FileResponse:
    row = (
        db.query(GeneratedAudio)
        .filter(GeneratedAudio.id == audio_id, GeneratedAudio.user_id == current_user.id)
        .first()
    )
    if not row or not row.storage_key:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Audio file not found.")
    path = resolve_storage_path(row.storage_key)
    if not path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Audio binary missing.")
    return FileResponse(path=str(path), filename=path.name)


# --- Document Intelligence ---
@router.post("/documents/ask", dependencies=[Depends(enforce_rate_limit)])
async def studio_documents_ask(
    payload: DocumentAskRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    return await ask_documents_for_user(
        db,
        current_user.id,
        question=payload.question,
        document_ids=payload.document_ids or None,
        model=payload.model,
    )
