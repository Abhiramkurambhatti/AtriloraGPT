from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models import UsageLog, User
from app.schemas.schemas import (
    UsageSummaryResponse,
    UserSettingsResponse,
    UserSettingsUpdate,
)
from app.services.chat_service import get_user_preferences

router = APIRouter(prefix="/api", tags=["Settings & Usage"])


@router.get("/settings", response_model=UserSettingsResponse)
def get_settings_route(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> UserSettingsResponse:
    prefs = get_user_preferences(db, current_user)
    return UserSettingsResponse.model_validate(prefs)


@router.put("/settings", response_model=UserSettingsResponse)
def update_settings_route(
    payload: UserSettingsUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> UserSettingsResponse:
    prefs = get_user_preferences(db, current_user)
    for field in (
        "default_model",
        "theme",
        "preferred_language",
        "response_preferences",
        "system_instructions",
        "remember_model",
        "temperature",
        "max_tokens",
    ):
        val = getattr(payload, field)
        if val is not None:
            setattr(prefs, field, val)
    db.commit()
    db.refresh(prefs)
    return UserSettingsResponse.model_validate(prefs)


@router.get("/usage", response_model=UsageSummaryResponse)
def get_usage_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> UsageSummaryResponse:
    totals = (
        db.query(
            func.count(UsageLog.id),
            func.coalesce(func.sum(UsageLog.prompt_tokens), 0),
            func.coalesce(func.sum(UsageLog.completion_tokens), 0),
            func.coalesce(func.sum(UsageLog.total_tokens), 0),
        )
        .filter(UsageLog.user_id == current_user.id)
        .one()
    )
    per_model_rows = (
        db.query(
            UsageLog.model,
            func.count(UsageLog.id),
            func.coalesce(func.sum(UsageLog.prompt_tokens), 0),
            func.coalesce(func.sum(UsageLog.completion_tokens), 0),
            func.coalesce(func.sum(UsageLog.total_tokens), 0),
        )
        .filter(UsageLog.user_id == current_user.id)
        .group_by(UsageLog.model)
        .order_by(func.sum(UsageLog.total_tokens).desc())
        .all()
    )
    recent = (
        db.query(UsageLog)
        .filter(UsageLog.user_id == current_user.id)
        .order_by(UsageLog.created_at.desc())
        .limit(15)
        .all()
    )
    return UsageSummaryResponse(
        total_requests=int(totals[0]),
        total_prompt_tokens=int(totals[1]),
        total_completion_tokens=int(totals[2]),
        total_tokens=int(totals[3]),
        per_model=[
            {
                "model": row[0],
                "requests": int(row[1]),
                "prompt_tokens": int(row[2]),
                "completion_tokens": int(row[3]),
                "total_tokens": int(row[4]),
            }
            for row in per_model_rows
        ],
        recent_logs=[
            {
                "id": r.id,
                "endpoint": r.endpoint,
                "model": r.model,
                "total_tokens": r.total_tokens,
                "created_at": r.created_at.isoformat(),
            }
            for r in recent
        ],
    )
