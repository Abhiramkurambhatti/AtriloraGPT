from __future__ import annotations

import shutil
import subprocess
from typing import Optional

from fastapi import HTTPException, status
from openai import AsyncOpenAI
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import GeneratedAudio, UploadedFile
from app.services.storage_service import resolve_storage_path, save_bytes_for_user


def is_audio_provider_configured() -> bool:
    settings = get_settings()
    return bool(settings.AUDIO_PROVIDER_API_KEY or settings.OPENAI_API_KEY)


def _get_audio_client() -> AsyncOpenAI:
    settings = get_settings()
    api_key = settings.AUDIO_PROVIDER_API_KEY or settings.OPENAI_API_KEY
    if not api_key:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "Audio Studio provider is not configured. "
                "Set AUDIO_PROVIDER_API_KEY or OPENAI_API_KEY on the server."
            ),
        )
    return AsyncOpenAI(
        api_key=api_key,
        base_url=settings.AUDIO_PROVIDER_BASE_URL or "https://api.openai.com/v1",
        timeout=settings.REQUEST_TIMEOUT_SECONDS,
    )


async def transcribe_audio_for_user(
    db: Session,
    user_id: str,
    source_file_id: str,
    language: Optional[str] = None,
) -> GeneratedAudio:
    source = (
        db.query(UploadedFile)
        .filter(
            UploadedFile.id == source_file_id,
            UploadedFile.user_id == user_id,
            UploadedFile.media_type.in_(["audio", "video"]),
        )
        .first()
    )
    if not source:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Audio/video file not found.",
        )

    client = _get_audio_client()
    settings = get_settings()
    source_path = resolve_storage_path(source.storage_key)
    if not source_path.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Source audio binary missing from storage.",
        )

    try:
        with open(source_path, "rb") as fh:
            kwargs: dict = {"model": settings.STT_DEFAULT_MODEL or "whisper-1", "file": fh}
            if language:
                kwargs["language"] = language
            resp = await client.audio.transcriptions.create(**kwargs)
        transcript_text = getattr(resp, "text", str(resp))
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Speech-to-text provider error: {exc}",
        ) from exc

    record = GeneratedAudio(
        user_id=user_id,
        prompt=f"Transcribe: {source.original_filename}",
        operation="transcribe",
        model=settings.STT_DEFAULT_MODEL or "whisper-1",
        provider="openai-compatible",
        source_file_id=source.id,
        storage_key=source.storage_key,
        transcript=transcript_text,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return record


async def text_to_speech_for_user(
    db: Session,
    user_id: str,
    text: str,
    voice: str = "alloy",
) -> GeneratedAudio:
    client = _get_audio_client()
    settings = get_settings()
    model = settings.TTS_DEFAULT_MODEL or "gpt-4o-mini-tts"

    try:
        resp = await client.audio.speech.create(
            model=model,
            voice=voice,
            input=text.strip(),
        )
        audio_bytes = resp.read()
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Text-to-speech provider error: {exc}",
        ) from exc

    storage_key, _ = save_bytes_for_user(user_id, "audio", "speech.mp3", audio_bytes)
    record = GeneratedAudio(
        user_id=user_id,
        prompt=text.strip()[:500],
        operation="tts",
        model=model,
        provider="openai-compatible",
        storage_key=storage_key,
        transcript=text.strip(),
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return record


def convert_audio_with_ffmpeg(
    db: Session,
    user_id: str,
    source_file_id: str,
    target_format: str = "mp3",
) -> GeneratedAudio:
    if not shutil.which("ffmpeg"):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="FFmpeg is not installed on this server.",
        )
    if target_format not in {"mp3", "wav", "ogg", "m4a"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported target audio format.",
        )

    source = (
        db.query(UploadedFile)
        .filter(
            UploadedFile.id == source_file_id,
            UploadedFile.user_id == user_id,
            UploadedFile.media_type.in_(["audio", "video"]),
        )
        .first()
    )
    if not source:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Source file not found.")

    in_path = resolve_storage_path(source.storage_key)
    out_key, out_path = save_bytes_for_user(user_id, "audio", f"converted.{target_format}", b"")
    out_path.unlink(missing_ok=True)

    proc = subprocess.run(
        ["ffmpeg", "-y", "-i", str(in_path), "-vn", str(out_path)],
        capture_output=True,
        text=True,
        timeout=120,
    )
    if proc.returncode != 0:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"FFmpeg conversion failed: {proc.stderr[-300:]}",
        )

    record = GeneratedAudio(
        user_id=user_id,
        prompt=f"Convert {source.original_filename} to {target_format}",
        operation="convert",
        model="ffmpeg",
        provider="ffmpeg-local",
        source_file_id=source.id,
        storage_key=out_key,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return record
