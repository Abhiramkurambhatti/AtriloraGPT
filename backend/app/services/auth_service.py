from __future__ import annotations

from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import create_access_token, hash_password, verify_password
from app.models import User, UserSettings


DEFAULT_WORKSPACE_EMAIL = "developer@atrilora.local"


def get_or_create_default_user(db: Session) -> User:
    """Provide a default local workspace user for immediate zero-friction access."""
    user = db.query(User).filter(User.email == DEFAULT_WORKSPACE_EMAIL).first()
    if user:
        return user

    user = User(
        email=DEFAULT_WORKSPACE_EMAIL,
        name="Atrilora Developer",
        password_hash=hash_password("local-workspace-account"),
    )
    db.add(user)
    db.flush()

    settings = get_settings()
    user_settings = UserSettings(
        user_id=user.id,
        default_model=settings.DEFAULT_MODEL,
        theme="dark",
    )
    db.add(user_settings)
    db.commit()
    db.refresh(user)
    return user


def register_user(db: Session, email: str, name: str, password: str) -> tuple[User, str]:
    normalized_email = email.strip().lower()
    existing = db.query(User).filter(User.email == normalized_email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    user = User(
        email=normalized_email,
        name=name.strip(),
        password_hash=hash_password(password),
    )
    db.add(user)
    db.flush()

    settings = get_settings()
    db.add(
        UserSettings(
            user_id=user.id,
            default_model=settings.DEFAULT_MODEL,
            theme="dark",
        )
    )
    db.commit()
    db.refresh(user)
    token = create_access_token(user.id)
    return user, token


def authenticate_user(db: Session, email: str, password: str) -> tuple[User, str]:
    normalized_email = email.strip().lower()
    user: Optional[User] = db.query(User).filter(User.email == normalized_email).first()
    if not user or not verify_password(password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    token = create_access_token(user.id)
    return user, token
