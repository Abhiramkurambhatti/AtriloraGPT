from __future__ import annotations

import json
from datetime import datetime, timezone
from typing import AsyncGenerator, Dict, List, Optional, Tuple

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.models_config import MODE_SYSTEM_INSTRUCTIONS, select_auto_model
from app.core.security import sanitize_text
from app.models import (
    Attachment,
    Conversation,
    Message,
    UsageLog,
    User,
    UserSettings,
)
from app.services.openrouter_service import openrouter_service

DEFAULT_SYSTEM_PROMPT = (
    "You are AtriloraGPT, a personal AI software engineering and problem-solving "
    "assistant developed by Atrilora Technologies. Provide accurate, well-structured, "
    "production-grade technical answers with clean code blocks and clear explanations."
)


def estimate_tokens(text: str) -> int:
    """Rough token estimate (~4 chars per token) for local tracking."""
    return max(1, len(text) // 4) if text else 0


def derive_title(prompt: str) -> str:
    clean = " ".join(prompt.strip().split())
    if len(clean) <= 52:
        return clean or "New Chat"
    return clean[:49] + "..."


def get_user_preferences(db: Session, user: User) -> UserSettings:
    prefs = db.query(UserSettings).filter(UserSettings.user_id == user.id).first()
    if not prefs:
        settings = get_settings()
        prefs = UserSettings(
            user_id=user.id,
            default_model=settings.DEFAULT_MODEL,
            theme="dark",
        )
        db.add(prefs)
        db.commit()
        db.refresh(prefs)
    return prefs


def build_message_context(
    db: Session,
    conversation: Conversation,
    user_prefs: UserSettings,
    override_system_prompt: Optional[str] = None,
    mode: str = "chat",
) -> List[Dict[str, str]]:
    """Assemble system instructions + recent conversation history for context retention."""
    system_parts = [DEFAULT_SYSTEM_PROMPT]
    mode_instruction = MODE_SYSTEM_INSTRUCTIONS.get(mode)
    if mode_instruction:
        system_parts.append(mode_instruction)
    if user_prefs.system_instructions:
        system_parts.append(f"User Custom Instructions:\n{user_prefs.system_instructions}")
    if override_system_prompt or conversation.system_prompt:
        system_parts.append(override_system_prompt or conversation.system_prompt or "")

    messages_payload: List[Dict[str, str]] = [
        {"role": "system", "content": "\n\n".join(p for p in system_parts if p)}
    ]

    history = (
        db.query(Message)
        .filter(Message.conversation_id == conversation.id)
        .order_by(Message.created_at.asc())
        .all()
    )
    # Keep last 30 messages to stay well within context limits
    for msg in history[-30:]:
        if msg.role in {"user", "assistant"}:
            messages_payload.append({"role": msg.role, "content": msg.content})
    return messages_payload


def _attach_files_to_prompt(
    db: Session, user: User, user_text: str, attachment_ids: List[str]
) -> Tuple[str, List[Attachment]]:
    if not attachment_ids:
        return user_text, []
    attachments = (
        db.query(Attachment)
        .filter(Attachment.id.in_(attachment_ids), Attachment.user_id == user.id)
        .all()
    )
    if not attachments:
        return user_text, []

    blocks = [user_text, "\n\n--- Attached Files ---"]
    for att in attachments:
        blocks.append(f"\n### File: `{att.filename}`\n```\n{att.extracted_text}\n```")
    return "\n".join(blocks), attachments


def get_or_create_conversation(
    db: Session,
    user: User,
    conversation_id: Optional[str],
    initial_prompt: str,
    model: str,
    mode: str = "chat",
    system_prompt: Optional[str] = None,
) -> Conversation:
    if conversation_id:
        conv = (
            db.query(Conversation)
            .filter(Conversation.id == conversation_id, Conversation.user_id == user.id)
            .first()
        )
        if not conv:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Conversation not found.",
            )
        if model and conv.model != model:
            conv.model = model
        return conv

    conv = Conversation(
        user_id=user.id,
        title=derive_title(initial_prompt),
        model=model,
        mode=mode,
        system_prompt=system_prompt,
    )
    db.add(conv)
    db.commit()
    db.refresh(conv)
    return conv


def record_usage(
    db: Session,
    user_id: str,
    conversation_id: Optional[str],
    endpoint: str,
    model: str,
    prompt_tokens: int,
    completion_tokens: int,
) -> None:
    log = UsageLog(
        user_id=user_id,
        conversation_id=conversation_id,
        endpoint=endpoint,
        model=model,
        prompt_tokens=prompt_tokens,
        completion_tokens=completion_tokens,
        total_tokens=prompt_tokens + completion_tokens,
    )
    db.add(log)
    db.commit()


async def process_chat(
    db: Session,
    user: User,
    message_text: str,
    conversation_id: Optional[str] = None,
    model: Optional[str] = None,
    mode: str = "chat",
    auto_route: bool = False,
    system_prompt: Optional[str] = None,
    temperature: Optional[float] = None,
    max_tokens: Optional[int] = None,
    attachment_ids: Optional[List[str]] = None,
) -> Tuple[Conversation, Message, Message, str, Dict[str, int]]:
    prefs = get_user_preferences(db, user)
    clean_text = sanitize_text(message_text)
    if auto_route or mode == "auto" or model == "auto":
        target_model = select_auto_model(mode, clean_text)
    else:
        target_model = model or prefs.default_model or get_settings().DEFAULT_MODEL

    conv = get_or_create_conversation(
        db, user, conversation_id, clean_text, target_model, mode, system_prompt
    )
    full_prompt, attachments = _attach_files_to_prompt(
        db, user, clean_text, attachment_ids or []
    )

    user_msg = Message(
        conversation_id=conv.id,
        role="user",
        content=full_prompt,
        token_count=estimate_tokens(full_prompt),
    )
    db.add(user_msg)
    db.flush()
    for att in attachments:
        att.message_id = user_msg.id
    conv.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(user_msg)

    context = build_message_context(db, conv, prefs, system_prompt, mode=mode)
    reply_text, used_model, usage = await openrouter_service.chat_completion(
        messages=context,
        model=target_model,
        temperature=temperature if temperature is not None else prefs.temperature,
        max_tokens=max_tokens if max_tokens is not None else prefs.max_tokens,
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

    prompt_toks = usage.get("prompt_tokens") or estimate_tokens(full_prompt)
    comp_toks = usage.get("completion_tokens") or estimate_tokens(reply_text)
    record_usage(db, user.id, conv.id, "/api/chat", used_model, prompt_toks, comp_toks)

    return conv, user_msg, assistant_msg, used_model, usage


async def stream_chat(
    db: Session,
    user: User,
    message_text: str,
    conversation_id: Optional[str] = None,
    model: Optional[str] = None,
    mode: str = "chat",
    auto_route: bool = False,
    system_prompt: Optional[str] = None,
    temperature: Optional[float] = None,
    max_tokens: Optional[int] = None,
    attachment_ids: Optional[List[str]] = None,
) -> AsyncGenerator[str, None]:
    prefs = get_user_preferences(db, user)
    clean_text = sanitize_text(message_text)
    if auto_route or mode == "auto" or model == "auto":
        target_model = select_auto_model(mode, clean_text)
    else:
        target_model = model or prefs.default_model or get_settings().DEFAULT_MODEL

    conv = get_or_create_conversation(
        db, user, conversation_id, clean_text, target_model, mode, system_prompt
    )
    full_prompt, attachments = _attach_files_to_prompt(
        db, user, clean_text, attachment_ids or []
    )

    user_msg = Message(
        conversation_id=conv.id,
        role="user",
        content=full_prompt,
        token_count=estimate_tokens(full_prompt),
    )
    db.add(user_msg)
    db.flush()
    for att in attachments:
        att.message_id = user_msg.id
    conv.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(user_msg)

    yield f"data: {json.dumps({'type': 'meta', 'conversation_id': conv.id, 'user_message_id': user_msg.id, 'model': target_model, 'mode': mode})}\n\n"

    context = build_message_context(db, conv, prefs, system_prompt, mode=mode)
    accumulated: List[str] = []
    used_model = target_model

    async for event in openrouter_service.stream_chat_completion(
        messages=context,
        model=target_model,
        temperature=temperature if temperature is not None else prefs.temperature,
        max_tokens=max_tokens if max_tokens is not None else prefs.max_tokens,
    ):
        if event["type"] == "notice":
            used_model = event.get("model", used_model)
            yield f"data: {json.dumps({'type': 'notice', 'notice': event['notice'], 'model': used_model})}\n\n"
        elif event["type"] == "delta":
            accumulated.append(event["content"])
            used_model = event.get("model", target_model)
            yield f"data: {json.dumps({'type': 'delta', 'content': event['content'], 'model': used_model})}\n\n"
        elif event["type"] == "error":
            yield f"data: {json.dumps({'type': 'error', 'error': event['error']})}\n\n"
            return
        elif event["type"] == "done":
            used_model = event.get("model", target_model)

    final_content = "".join(accumulated)
    if final_content:
        assistant_msg = Message(
            conversation_id=conv.id,
            role="assistant",
            content=final_content,
            model=used_model,
            token_count=estimate_tokens(final_content),
        )
        db.add(assistant_msg)
        conv.updated_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(assistant_msg)

        record_usage(
            db,
            user.id,
            conv.id,
            "/api/chat/stream",
            used_model,
            estimate_tokens(full_prompt),
            estimate_tokens(final_content),
        )
        yield f"data: {json.dumps({'type': 'done', 'conversation_id': conv.id, 'message_id': assistant_msg.id, 'model': used_model})}\n\n"
    else:
        yield f"data: {json.dumps({'type': 'done', 'conversation_id': conv.id, 'model': used_model})}\n\n"
