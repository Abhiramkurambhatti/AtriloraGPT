from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.services.audio_service import is_audio_provider_configured
from app.services.image_service import is_image_provider_configured
from app.services.video_service import is_ffmpeg_available, is_video_provider_configured
from app.core.config import get_settings
from app.db.session import get_db
from app.models import (
    Conversation,
    GeneratedAudio,
    GeneratedImage,
    GeneratedVideo,
    Message,
    PinnedConversation,
    UploadedFile,
    UsageLog,
    User,
)
from app.schemas.schemas import (
    ConversationSummary,
    DashboardMediaItem,
    DashboardResponse,
    DashboardStats,
    UserResponse,
)

router = APIRouter(prefix="/api", tags=["Dashboard"])


@router.get("/dashboard", response_model=DashboardResponse)
def get_dashboard(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> DashboardResponse:
    settings = get_settings()

    pinned_ids = {
        row[0]
        for row in db.query(PinnedConversation.conversation_id)
        .filter(PinnedConversation.user_id == current_user.id)
        .all()
    }

    recent_convs_rows = (
        db.query(Conversation)
        .filter(Conversation.user_id == current_user.id)
        .order_by(Conversation.updated_at.desc())
        .limit(6)
        .all()
    )
    recent_conversations = [
        ConversationSummary(
            id=c.id,
            title=c.title,
            model=c.model,
            mode=c.mode,
            is_pinned=c.id in pinned_ids,
            created_at=c.created_at,
            updated_at=c.updated_at,
        )
        for c in recent_convs_rows
    ]

    recent_images_rows = (
        db.query(GeneratedImage)
        .filter(GeneratedImage.user_id == current_user.id)
        .order_by(GeneratedImage.created_at.desc())
        .limit(4)
        .all()
    )
    recent_images = [
        DashboardMediaItem(
            id=img.id,
            title=img.prompt[:80] or "Generated Image",
            subtitle=img.operation,
            media_type="image",
            created_at=img.created_at,
        )
        for img in recent_images_rows
    ]

    recent_videos_rows = (
        db.query(GeneratedVideo)
        .filter(GeneratedVideo.user_id == current_user.id)
        .order_by(GeneratedVideo.created_at.desc())
        .limit(4)
        .all()
    )
    recent_videos = [
        DashboardMediaItem(
            id=vid.id,
            title=vid.prompt[:80] or "Video Project",
            subtitle=vid.status,
            media_type="video",
            created_at=vid.created_at,
        )
        for vid in recent_videos_rows
    ]

    recent_audio_rows = (
        db.query(GeneratedAudio)
        .filter(GeneratedAudio.user_id == current_user.id)
        .order_by(GeneratedAudio.created_at.desc())
        .limit(4)
        .all()
    )
    recent_audio = [
        DashboardMediaItem(
            id=aud.id,
            title=aud.prompt[:80] or "Audio Track",
            subtitle=aud.operation,
            media_type="audio",
            created_at=aud.created_at,
        )
        for aud in recent_audio_rows
    ]

    recent_docs_rows = (
        db.query(UploadedFile)
        .filter(
            UploadedFile.user_id == current_user.id,
            UploadedFile.media_type.in_(["document", "spreadsheet", "code", "archive"]),
        )
        .order_by(UploadedFile.created_at.desc())
        .limit(4)
        .all()
    )
    recent_documents = [
        DashboardMediaItem(
            id=doc.id,
            title=doc.original_filename,
            subtitle=doc.media_type,
            media_type=doc.media_type,
            created_at=doc.created_at,
        )
        for doc in recent_docs_rows
    ]

    total_conversations = (
        db.query(func.count(Conversation.id))
        .filter(Conversation.user_id == current_user.id)
        .scalar()
        or 0
    )
    total_messages = (
        db.query(func.count(Message.id))
        .join(Conversation, Message.conversation_id == Conversation.id)
        .filter(Conversation.user_id == current_user.id)
        .scalar()
        or 0
    )
    total_files = (
        db.query(func.count(UploadedFile.id))
        .filter(UploadedFile.user_id == current_user.id)
        .scalar()
        or 0
    )
    total_images = (
        db.query(func.count(GeneratedImage.id))
        .filter(GeneratedImage.user_id == current_user.id)
        .scalar()
        or 0
    )
    total_videos = (
        db.query(func.count(GeneratedVideo.id))
        .filter(GeneratedVideo.user_id == current_user.id)
        .scalar()
        or 0
    )
    total_audio = (
        db.query(func.count(GeneratedAudio.id))
        .filter(GeneratedAudio.user_id == current_user.id)
        .scalar()
        or 0
    )
    total_tokens = (
        db.query(func.coalesce(func.sum(UsageLog.total_tokens), 0))
        .filter(UsageLog.user_id == current_user.id)
        .scalar()
        or 0
    )

    return DashboardResponse(
        user=UserResponse.model_validate(current_user),
        stats=DashboardStats(
            total_conversations=int(total_conversations),
            total_messages=int(total_messages),
            total_files=int(total_files),
            total_images=int(total_images),
            total_videos=int(total_videos),
            total_audio=int(total_audio),
            total_tokens=int(total_tokens),
        ),
        recent_conversations=recent_conversations,
        recent_images=recent_images,
        recent_videos=recent_videos,
        recent_audio=recent_audio,
        recent_documents=recent_documents,
        capabilities={
            "llm_chat": bool(settings.OPENROUTER_API_KEY),
            "google_oauth": bool(settings.GOOGLE_CLIENT_ID),
            "image_studio": is_image_provider_configured(),
            "video_studio": is_video_provider_configured() or is_ffmpeg_available(),
            "audio_studio": is_audio_provider_configured() or is_ffmpeg_available(),
            "document_rag": True,
        },
    )
