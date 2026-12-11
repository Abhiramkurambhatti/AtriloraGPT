from __future__ import annotations

import asyncio
import json
import shutil
import subprocess
from typing import Optional

import httpx
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.session import SessionLocal
from app.models import BackgroundJob, GeneratedVideo, UploadedFile
from app.services.storage_service import resolve_storage_path, save_bytes_for_user


def is_ffmpeg_available() -> bool:
    return shutil.which("ffmpeg") is not None


def is_video_provider_configured() -> bool:
    settings = get_settings()
    return bool(settings.VIDEO_PROVIDER_BASE_URL and settings.VIDEO_PROVIDER_API_KEY)


def create_video_job(
    db: Session,
    user_id: str,
    operation: str,
    source_file_id: Optional[str],
    params: dict,
) -> tuple[GeneratedVideo, BackgroundJob]:
    if not is_ffmpeg_available():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="FFmpeg is not installed on this server. Install ffmpeg to process videos.",
        )

    source = (
        db.query(UploadedFile)
        .filter(
            UploadedFile.id == source_file_id,
            UploadedFile.user_id == user_id,
            UploadedFile.media_type == "video",
        )
        .first()
    )
    if not source:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Source video file not found.",
        )

    video = GeneratedVideo(
        user_id=user_id,
        prompt=f"FFmpeg {operation}",
        operation=operation,
        model="ffmpeg",
        provider="ffmpeg-local",
        source_file_id=source.id,
        status="queued",
    )
    db.add(video)
    db.flush()

    job = BackgroundJob(
        user_id=user_id,
        job_type=f"video_{operation}",
        status="queued",
        progress=0,
        input_json=json.dumps({"video_id": video.id, "source_file_id": source.id, **params}),
    )
    db.add(job)
    db.commit()
    db.refresh(video)
    db.refresh(job)
    return video, job


async def run_ffmpeg_video_job(job_id: str) -> None:
    """Execute deterministic FFmpeg video processing in background task."""
    with SessionLocal() as db:
        job = db.query(BackgroundJob).filter(BackgroundJob.id == job_id).first()
        if not job:
            return
        payload = json.loads(job.input_json or "{}")
        video_id = payload.get("video_id")
        source_file_id = payload.get("source_file_id")
        video = db.query(GeneratedVideo).filter(GeneratedVideo.id == video_id).first()
        source = db.query(UploadedFile).filter(UploadedFile.id == source_file_id).first()
        if not video or not source:
            job.status = "failed"
            job.error_message = "Missing video or source file record."
            db.commit()
            return

        job.status = "processing"
        job.progress = 20
        video.status = "processing"
        db.commit()

        in_path = resolve_storage_path(source.storage_key)
        out_ext = ".mp3" if video.operation == "extract_audio" else ".mp4"
        out_key, out_path = save_bytes_for_user(
            job.user_id, "videos", f"processed{out_ext}", b""
        )
        out_path.unlink(missing_ok=True)

        cmd = ["ffmpeg", "-y", "-i", str(in_path)]
        if video.operation == "trim":
            start_s = str(payload.get("start_seconds", 0))
            duration_s = str(payload.get("duration_seconds", 10))
            cmd += ["-ss", start_s, "-t", duration_s, "-c", "copy", str(out_path)]
        elif video.operation == "compress":
            cmd += ["-vcodec", "libx264", "-crf", "28", "-preset", "fast", str(out_path)]
        elif video.operation == "extract_audio":
            cmd += ["-vn", "-acodec", "libmp3lame", "-q:a", "4", str(out_path)]
        else:
            cmd += ["-c", "copy", str(out_path)]

        try:
            proc = await asyncio.to_thread(
                subprocess.run,
                cmd,
                capture_output=True,
                text=True,
                timeout=300,
            )
            if proc.returncode != 0:
                raise RuntimeError(proc.stderr[-500:] if proc.stderr else "FFmpeg failed")

            video.storage_key = out_key
            video.status = "completed"
            job.status = "completed"
            job.progress = 100
            job.result_json = json.dumps({"video_id": video.id, "storage_key": out_key})
            db.commit()
        except Exception as exc:
            video.status = "failed"
            job.status = "failed"
            job.error_message = str(exc)
            db.commit()


async def generate_ai_video_for_user(
    db: Session,
    user_id: str,
    prompt: str,
) -> GeneratedVideo:
    settings = get_settings()
    if not is_video_provider_configured():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "AI Video Generation provider is not configured. "
                "Set VIDEO_PROVIDER_BASE_URL and VIDEO_PROVIDER_API_KEY on the server."
            ),
        )

    async with httpx.AsyncClient(timeout=60.0) as client:
        resp = await client.post(
            f"{settings.VIDEO_PROVIDER_BASE_URL.rstrip('/')}/videos/generations",
            headers={"Authorization": f"Bearer {settings.VIDEO_PROVIDER_API_KEY}"},
            json={"prompt": prompt, "model": settings.VIDEO_DEFAULT_MODEL},
        )
        if resp.status_code >= 400:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail=f"Video provider error ({resp.status_code}): {resp.text[:300]}",
            )
        data = resp.json()

    video = GeneratedVideo(
        user_id=user_id,
        prompt=prompt,
        operation="generate",
        model=settings.VIDEO_DEFAULT_MODEL or "external-video",
        provider="external",
        status=data.get("status", "queued"),
    )
    db.add(video)
    db.commit()
    db.refresh(video)
    return video
