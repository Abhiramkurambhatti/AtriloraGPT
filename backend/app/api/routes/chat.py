from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.security import enforce_rate_limit, sanitize_text
from app.db.session import get_db
from app.models import Conversation, Message, User
from app.schemas.schemas import (
    ChatRequest,
    ChatResponse,
    EditMessageRequest,
    MessageResponse,
    RegenerateRequest,
)
from app.services.chat_service import (
    build_message_context,
    estimate_tokens,
    get_user_preferences,
    process_chat,
    record_usage,
    stream_chat,
)
from app.services.openrouter_service import openrouter_service

router = APIRouter(prefix="/api/chat", tags=["Chat"])


@router.post(
    "",
    response_model=ChatResponse,
    dependencies=[Depends(enforce_rate_limit)],
)
async def chat_endpoint(
    payload: ChatRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ChatResponse:
    conv, user_msg, assistant_msg, used_model, usage = await process_chat(
        db=db,
        user=current_user,
        message_text=payload.message,
        conversation_id=payload.conversation_id,
        model=payload.model,
        mode=payload.mode,
        auto_route=payload.auto_route,
        system_prompt=payload.system_prompt,
        temperature=payload.temperature,
        max_tokens=payload.max_tokens,
        attachment_ids=payload.attachment_ids,
    )
    return ChatResponse(
        conversation_id=conv.id,
        user_message=MessageResponse.model_validate(user_msg),
        assistant_message=MessageResponse.model_validate(assistant_msg),
        model=used_model,
        usage=usage,
    )


@router.post(
    "/stream",
    dependencies=[Depends(enforce_rate_limit)],
)
async def chat_stream_endpoint(
    payload: ChatRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> StreamingResponse:
    generator = stream_chat(
        db=db,
        user=current_user,
        message_text=payload.message,
        conversation_id=payload.conversation_id,
        model=payload.model,
        mode=payload.mode,
        auto_route=payload.auto_route,
        system_prompt=payload.system_prompt,
        temperature=payload.temperature,
        max_tokens=payload.max_tokens,
        attachment_ids=payload.attachment_ids,
    )
    return StreamingResponse(
        generator,
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.post(
    "/regenerate",
    response_model=ChatResponse,
    dependencies=[Depends(enforce_rate_limit)],
)
async def regenerate_last_response(
    payload: RegenerateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ChatResponse:
    conv = (
        db.query(Conversation)
        .filter(
            Conversation.id == payload.conversation_id,
            Conversation.user_id == current_user.id,
        )
        .first()
    )
    if not conv:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found."
        )

    messages = (
        db.query(Message)
        .filter(Message.conversation_id == conv.id)
        .order_by(Message.created_at.asc())
        .all()
    )
    if not messages:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Conversation has no messages to regenerate.",
        )

    if messages[-1].role == "assistant":
        db.delete(messages[-1])
        db.commit()
        messages.pop()

    if not messages or messages[-1].role != "user":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No user prompt found to regenerate from.",
        )

    last_user_msg = messages[-1]
    prefs = get_user_preferences(db, current_user)
    target_model = payload.model or conv.model or prefs.default_model
    context = build_message_context(db, conv, prefs)

    reply_text, used_model, usage = await openrouter_service.chat_completion(
        messages=context,
        model=target_model,
        temperature=prefs.temperature,
        max_tokens=prefs.max_tokens,
    )

    assistant_msg = Message(
        conversation_id=conv.id,
        role="assistant",
        content=reply_text,
        model=used_model,
        token_count=usage.get("completion_tokens") or estimate_tokens(reply_text),
    )
    db.add(assistant_msg)
    conv.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(assistant_msg)

    record_usage(
        db,
        current_user.id,
        conv.id,
        "/api/chat/regenerate",
        used_model,
        usage.get("prompt_tokens") or 0,
        usage.get("completion_tokens") or estimate_tokens(reply_text),
    )

    return ChatResponse(
        conversation_id=conv.id,
        user_message=MessageResponse.model_validate(last_user_msg),
        assistant_message=MessageResponse.model_validate(assistant_msg),
        model=used_model,
        usage=usage,
    )


@router.post(
    "/edit",
    response_model=ChatResponse,
    dependencies=[Depends(enforce_rate_limit)],
)
async def edit_and_resend(
    payload: EditMessageRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ChatResponse:
    conv = (
        db.query(Conversation)
        .filter(
            Conversation.id == payload.conversation_id,
            Conversation.user_id == current_user.id,
        )
        .first()
    )
    if not conv:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found."
        )

    target_msg = (
        db.query(Message)
        .filter(
            Message.id == payload.message_id,
            Message.conversation_id == conv.id,
            Message.role == "user",
        )
        .first()
    )
    if not target_msg:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="User message not found."
        )

    # Delete all messages created after the edited message
    subsequent = (
        db.query(Message)
        .filter(
            Message.conversation_id == conv.id,
            Message.created_at > target_msg.created_at,
        )
        .all()
    )
    for m in subsequent:
        db.delete(m)

    target_msg.content = sanitize_text(payload.new_content)
    target_msg.token_count = estimate_tokens(target_msg.content)
    conv.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(target_msg)

    prefs = get_user_preferences(db, current_user)
    target_model = payload.model or conv.model or prefs.default_model
    context = build_message_context(db, conv, prefs)

    reply_text, used_model, usage = await openrouter_service.chat_completion(
        messages=context,
        model=target_model,
        temperature=prefs.temperature,
        max_tokens=prefs.max_tokens,
    )

    assistant_msg = Message(
        conversation_id=conv.id,
        role="assistant",
        content=reply_text,
        model=used_model,
        token_count=usage.get("completion_tokens") or estimate_tokens(reply_text),
    )
    db.add(assistant_msg)
    conv.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(assistant_msg)

    return ChatResponse(
        conversation_id=conv.id,
        user_message=MessageResponse.model_validate(target_msg),
        assistant_message=MessageResponse.model_validate(assistant_msg),
        model=used_model,
        usage=usage,
    )
