from __future__ import annotations

from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models import Conversation, Message, PinnedConversation, User
from app.schemas.schemas import (
    ConversationCreate,
    ConversationDetail,
    ConversationSummary,
    ConversationUpdate,
    MessageResponse,
)

router = APIRouter(prefix="/api/conversations", tags=["Conversations"])


def _get_user_conversation(
    db: Session, user: User, conversation_id: str
) -> Conversation:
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
    return conv


@router.get("", response_model=List[ConversationSummary])
def list_conversations(
    q: Optional[str] = Query(default=None, description="Search query for title or content"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> List[ConversationSummary]:
    pinned_ids = {
        p.conversation_id
        for p in db.query(PinnedConversation)
        .filter(PinnedConversation.user_id == current_user.id)
        .all()
    }

    query = db.query(Conversation).filter(Conversation.user_id == current_user.id)
    if q and q.strip():
        term = f"%{q.strip()}%"
        matching_msg_conv_ids = (
            db.query(Message.conversation_id)
            .filter(Message.content.ilike(term))
            .distinct()
        )
        query = query.filter(
            (Conversation.title.ilike(term)) | (Conversation.id.in_(matching_msg_conv_ids))
        )

    convs = query.order_by(Conversation.updated_at.desc()).all()
    return [
        ConversationSummary(
            id=c.id,
            title=c.title,
            model=c.model,
            mode=c.mode,
            is_pinned=c.id in pinned_ids,
            created_at=c.created_at,
            updated_at=c.updated_at,
        )
        for c in convs
    ]


@router.post("", response_model=ConversationSummary, status_code=status.HTTP_201_CREATED)
def create_conversation(
    payload: ConversationCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ConversationSummary:
    conv = Conversation(
        user_id=current_user.id,
        title=payload.title.strip() or "New Chat",
        model=payload.model,
        mode=payload.mode,
        system_prompt=payload.system_prompt,
    )
    db.add(conv)
    db.commit()
    db.refresh(conv)
    return ConversationSummary(
        id=conv.id,
        title=conv.title,
        model=conv.model,
        mode=conv.mode,
        is_pinned=False,
        created_at=conv.created_at,
        updated_at=conv.updated_at,
    )


@router.get("/{conversation_id}", response_model=ConversationDetail)
def get_conversation(
    conversation_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ConversationDetail:
    conv = _get_user_conversation(db, current_user, conversation_id)
    is_pinned = (
        db.query(PinnedConversation)
        .filter(
            PinnedConversation.user_id == current_user.id,
            PinnedConversation.conversation_id == conv.id,
        )
        .first()
        is not None
    )
    return ConversationDetail(
        id=conv.id,
        title=conv.title,
        model=conv.model,
        mode=conv.mode,
        is_pinned=is_pinned,
        system_prompt=conv.system_prompt,
        created_at=conv.created_at,
        updated_at=conv.updated_at,
        messages=[MessageResponse.model_validate(m) for m in conv.messages],
    )


@router.patch("/{conversation_id}", response_model=ConversationSummary)
def update_conversation(
    conversation_id: str,
    payload: ConversationUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ConversationSummary:
    conv = _get_user_conversation(db, current_user, conversation_id)
    if payload.title is not None:
        conv.title = payload.title.strip() or conv.title
    if payload.model is not None:
        conv.model = payload.model
    if payload.system_prompt is not None:
        conv.system_prompt = payload.system_prompt
    db.commit()
    db.refresh(conv)
    is_pinned = (
        db.query(PinnedConversation)
        .filter(
            PinnedConversation.user_id == current_user.id,
            PinnedConversation.conversation_id == conv.id,
        )
        .first()
        is not None
    )
    return ConversationSummary(
        id=conv.id,
        title=conv.title,
        model=conv.model,
        mode=conv.mode,
        is_pinned=is_pinned,
        created_at=conv.created_at,
        updated_at=conv.updated_at,
    )


@router.delete("/{conversation_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_conversation(
    conversation_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Response:
    conv = _get_user_conversation(db, current_user, conversation_id)
    db.delete(conv)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{conversation_id}/pin")
def toggle_pin_conversation(
    conversation_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> dict:
    conv = _get_user_conversation(db, current_user, conversation_id)
    existing = (
        db.query(PinnedConversation)
        .filter(
            PinnedConversation.user_id == current_user.id,
            PinnedConversation.conversation_id == conv.id,
        )
        .first()
    )
    if existing:
        db.delete(existing)
        db.commit()
        return {"conversation_id": conv.id, "is_pinned": False}
    pin = PinnedConversation(user_id=current_user.id, conversation_id=conv.id)
    db.add(pin)
    db.commit()
    return {"conversation_id": conv.id, "is_pinned": True}


@router.get("/{conversation_id}/export")
def export_conversation_markdown(
    conversation_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Response:
    conv = _get_user_conversation(db, current_user, conversation_id)
    lines = [
        f"# {conv.title}",
        "",
        f"- **Platform:** AtriloraGPT (Atrilora Technologies)",
        f"- **Model:** `{conv.model}`",
        f"- **Exported:** {conv.updated_at.isoformat()}",
        "",
        "---",
        "",
    ]
    for msg in conv.messages:
        role_label = "User" if msg.role == "user" else "AtriloraGPT"
        lines.append(f"### {role_label}")
        lines.append("")
        lines.append(msg.content)
        lines.append("")
        lines.append("---")
        lines.append("")

    md_content = "\n".join(lines)
    safe_title = "".join(c if c.isalnum() or c in "-_" else "_" for c in conv.title)[:40]
    return Response(
        content=md_content,
        media_type="text/markdown",
        headers={
            "Content-Disposition": f'attachment; filename="{safe_title or "conversation"}.md"'
        },
    )
