from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

from fastapi import Depends, Header, HTTPException, status
from sqlalchemy.orm import Session

from app.core.security import decode_access_token_payload
from app.db.session import get_db
from app.models import User, UserSession


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def get_current_user_and_session(
    authorization: Optional[str] = Header(default=None),
    db: Session = Depends(get_db),
) -> tuple[User, Optional[str]]:
    """Resolve authenticated user & session from Bearer JWT; raise 401 if invalid."""
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please sign in.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = authorization.split(" ", 1)[1].strip()
    payload = decode_access_token_payload(token)
    if not payload or not payload.get("sub"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user_id = payload["sub"]
    session_id = payload.get("jti")

    user = db.query(User).filter(User.id == user_id, User.is_active.is_(True)).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account not found or deactivated.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if session_id:
        session = (
            db.query(UserSession)
            .filter(UserSession.id == session_id, UserSession.user_id == user.id)
            .first()
        )
        if (
            not session
            or session.is_revoked
            or _ensure_utc(session.expires_at) < datetime.now(timezone.utc)
        ):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Session has expired or been revoked. Please sign in again.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        session.last_active_at = datetime.now(timezone.utc)
        db.commit()

    return user, session_id


def get_current_user(
    auth: tuple[User, Optional[str]] = Depends(get_current_user_and_session),
) -> User:
    return auth[0]
