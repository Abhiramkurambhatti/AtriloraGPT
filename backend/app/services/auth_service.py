from __future__ import annotations

import smtplib
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from typing import Optional

import httpx
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.logging import logger
from app.core.security import (
    create_access_token,
    generate_one_time_token,
    hash_password,
    hash_token,
    verify_password,
)
from app.models import AuditLog, AuthToken, User, UserProfile, UserSession, UserSettings

DEFAULT_WORKSPACE_EMAIL = "developer@atrilora.local"


def _ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def _record_audit(
    db: Session,
    action: str,
    user_id: Optional[str] = None,
    resource_type: str = "",
    resource_id: str = "",
    ip_address: str = "",
    details: str = "",
) -> None:
    db.add(
        AuditLog(
            user_id=user_id,
            action=action,
            resource_type=resource_type,
            resource_id=resource_id,
            ip_address=ip_address,
            details=details,
        )
    )


def _send_email_if_configured(to_email: str, subject: str, body: str) -> bool:
    settings = get_settings()
    if not settings.SMTP_HOST:
        return False
    try:
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = settings.SMTP_FROM_EMAIL
        msg["To"] = to_email
        msg.set_content(body)
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as server:
            server.starttls()
            if settings.SMTP_USER and settings.SMTP_PASSWORD:
                server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            server.send_message(msg)
        return True
    except Exception as exc:
        logger.warning("Failed to send email to %s: %s", to_email, exc)
        return False


def _create_user_session(
    db: Session,
    user: User,
    remember_me: bool = False,
    user_agent: str = "",
    ip_address: str = "",
) -> tuple[UserSession, str]:
    settings = get_settings()
    minutes = (
        settings.REMEMBER_ME_EXPIRE_MINUTES
        if remember_me
        else settings.ACCESS_TOKEN_EXPIRE_MINUTES
    )
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=minutes)
    session = UserSession(
        user_id=user.id,
        user_agent=user_agent[:300],
        ip_address=ip_address[:64],
        remember_me=remember_me,
        expires_at=expires_at,
    )
    db.add(session)
    db.flush()
    token = create_access_token(
        subject=user.id,
        session_id=session.id,
        expires_delta=timedelta(minutes=minutes),
    )
    return session, token


def _ensure_profile_and_settings(db: Session, user: User) -> None:
    settings = get_settings()
    if not user.profile:
        db.add(
            UserProfile(
                user_id=user.id,
                full_name=user.name,
                avatar_url=user.avatar_url,
                preferred_model=settings.DEFAULT_MODEL,
            )
        )
    if not user.settings:
        db.add(
            UserSettings(
                user_id=user.id,
                default_model=settings.DEFAULT_MODEL,
                theme="dark",
            )
        )


def get_or_create_default_user(db: Session) -> User:
    """Provide a default local workspace user when explicitly enabled."""
    user = db.query(User).filter(User.email == DEFAULT_WORKSPACE_EMAIL).first()
    if user:
        return user

    user = User(
        email=DEFAULT_WORKSPACE_EMAIL,
        name="Atrilora Developer",
        password_hash=hash_password("local-workspace-account"),
        email_verified=True,
    )
    db.add(user)
    db.flush()
    _ensure_profile_and_settings(db, user)
    db.commit()
    db.refresh(user)
    return user


def _issue_auth_token(
    db: Session, user_id: str, token_type: str, ttl_minutes: int = 60
) -> str:
    raw, digest = generate_one_time_token()
    db.add(
        AuthToken(
            user_id=user_id,
            token_hash=digest,
            token_type=token_type,
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=ttl_minutes),
        )
    )
    return raw


def register_user(
    db: Session,
    email: str,
    name: str,
    password: str,
    user_agent: str = "",
    ip_address: str = "",
) -> tuple[User, UserSession, str, str]:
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
        auth_provider="local",
        email_verified=False,
        last_login_at=datetime.now(timezone.utc),
    )
    db.add(user)
    db.flush()
    _ensure_profile_and_settings(db, user)

    verify_token = _issue_auth_token(db, user.id, "email_verify", ttl_minutes=1440)
    session, jwt_token = _create_user_session(
        db, user, remember_me=False, user_agent=user_agent, ip_address=ip_address
    )
    _record_audit(
        db,
        action="user_registered",
        user_id=user.id,
        resource_type="user",
        resource_id=user.id,
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(user)

    settings = get_settings()
    verify_url = f"{settings.FRONTEND_URL}/?verify_token={verify_token}"
    sent = _send_email_if_configured(
        user.email,
        "Verify your AtriloraGPT 2.0 account",
        f"Welcome to AtriloraGPT 2.0!\n\nVerify your email by opening:\n{verify_url}\n",
    )
    if not sent:
        logger.info("Email verification link for %s: %s", user.email, verify_url)

    return user, session, jwt_token, verify_token


def authenticate_user(
    db: Session,
    email: str,
    password: str,
    remember_me: bool = False,
    user_agent: str = "",
    ip_address: str = "",
) -> tuple[User, UserSession, str]:
    normalized_email = email.strip().lower()
    user: Optional[User] = db.query(User).filter(User.email == normalized_email).first()
    if not user or not verify_password(password, user.password_hash):
        _record_audit(
            db,
            action="login_failed",
            resource_type="user",
            ip_address=ip_address,
            details=f"email={normalized_email}",
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated.",
        )

    user.last_login_at = datetime.now(timezone.utc)
    _ensure_profile_and_settings(db, user)
    session, token = _create_user_session(
        db, user, remember_me=remember_me, user_agent=user_agent, ip_address=ip_address
    )
    _record_audit(
        db,
        action="login_success",
        user_id=user.id,
        resource_type="session",
        resource_id=session.id,
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(user)
    return user, session, token


async def authenticate_google_user(
    db: Session,
    id_token: str,
    remember_me: bool = True,
    user_agent: str = "",
    ip_address: str = "",
) -> tuple[User, UserSession, str]:
    settings = get_settings()
    if not settings.GOOGLE_CLIENT_ID:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Google authentication is not configured on this server (missing GOOGLE_CLIENT_ID).",
        )

    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.get(
            "https://oauth2.googleapis.com/tokeninfo",
            params={"id_token": id_token},
        )
    if resp.status_code != 200:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Google ID token.",
        )

    info = resp.json()
    if info.get("aud") != settings.GOOGLE_CLIENT_ID:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google token audience mismatch.",
        )
    email = (info.get("email") or "").strip().lower()
    if not email or str(info.get("email_verified", "")).lower() != "true":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google account email is missing or not verified.",
        )

    google_sub = info.get("sub")
    name = (info.get("name") or email.split("@")[0]).strip()
    avatar_url = info.get("picture")

    user = db.query(User).filter(User.google_sub == google_sub).first()
    if not user:
        user = db.query(User).filter(User.email == email).first()

    if user:
        user.google_sub = google_sub or user.google_sub
        user.email_verified = True
        if avatar_url and not user.avatar_url:
            user.avatar_url = avatar_url
        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This account has been deactivated.",
            )
    else:
        user = User(
            email=email,
            name=name,
            password_hash=hash_password(generate_one_time_token()[0]),
            avatar_url=avatar_url,
            auth_provider="google",
            google_sub=google_sub,
            email_verified=True,
        )
        db.add(user)
        db.flush()

    user.last_login_at = datetime.now(timezone.utc)
    _ensure_profile_and_settings(db, user)
    session, token = _create_user_session(
        db, user, remember_me=remember_me, user_agent=user_agent, ip_address=ip_address
    )
    _record_audit(
        db,
        action="login_google",
        user_id=user.id,
        resource_type="session",
        resource_id=session.id,
        ip_address=ip_address,
    )
    db.commit()
    db.refresh(user)
    return user, session, token


def verify_email_token(db: Session, raw_token: str) -> User:
    digest = hash_token(raw_token)
    record = (
        db.query(AuthToken)
        .filter(
            AuthToken.token_hash == digest,
            AuthToken.token_type == "email_verify",
            AuthToken.used_at.is_(None),
        )
        .first()
    )
    if not record or _ensure_utc(record.expires_at) < datetime.now(timezone.utc):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired email verification token.",
        )

    user = db.query(User).filter(User.id == record.user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    record.used_at = datetime.now(timezone.utc)
    user.email_verified = True
    _record_audit(db, action="email_verified", user_id=user.id, resource_type="user", resource_id=user.id)
    db.commit()
    db.refresh(user)
    return user


def resend_verification_email(db: Session, user: User) -> Optional[str]:
    if user.email_verified:
        return None
    raw = _issue_auth_token(db, user.id, "email_verify", ttl_minutes=1440)
    db.commit()
    settings = get_settings()
    verify_url = f"{settings.FRONTEND_URL}/?verify_token={raw}"
    sent = _send_email_if_configured(
        user.email,
        "Verify your AtriloraGPT 2.0 account",
        f"Verify your email by opening:\n{verify_url}\n",
    )
    if not sent:
        logger.info("Resent email verification link for %s: %s", user.email, verify_url)
    return raw


def request_password_reset(db: Session, email: str, ip_address: str = "") -> Optional[str]:
    normalized_email = email.strip().lower()
    user = db.query(User).filter(User.email == normalized_email).first()
    if not user:
        return None

    raw = _issue_auth_token(db, user.id, "password_reset", ttl_minutes=30)
    _record_audit(
        db,
        action="password_reset_requested",
        user_id=user.id,
        resource_type="user",
        resource_id=user.id,
        ip_address=ip_address,
    )
    db.commit()

    settings = get_settings()
    reset_url = f"{settings.FRONTEND_URL}/?reset_token={raw}"
    sent = _send_email_if_configured(
        user.email,
        "Reset your AtriloraGPT 2.0 password",
        f"Reset your password by opening:\n{reset_url}\n\nThis link expires in 30 minutes.",
    )
    if not sent:
        logger.info("Password reset link for %s: %s", user.email, reset_url)
    return raw


def reset_password_with_token(
    db: Session, raw_token: str, new_password: str, ip_address: str = ""
) -> None:
    digest = hash_token(raw_token)
    record = (
        db.query(AuthToken)
        .filter(
            AuthToken.token_hash == digest,
            AuthToken.token_type == "password_reset",
            AuthToken.used_at.is_(None),
        )
        .first()
    )
    if not record or _ensure_utc(record.expires_at) < datetime.now(timezone.utc):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired password reset token.",
        )

    user = db.query(User).filter(User.id == record.user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    record.used_at = datetime.now(timezone.utc)
    user.password_hash = hash_password(new_password)

    # Revoke all existing sessions on password reset
    db.query(UserSession).filter(UserSession.user_id == user.id).update(
        {"is_revoked": True}
    )
    _record_audit(
        db,
        action="password_reset_completed",
        user_id=user.id,
        resource_type="user",
        resource_id=user.id,
        ip_address=ip_address,
    )
    db.commit()


def change_user_password(
    db: Session, user: User, current_password: str, new_password: str
) -> None:
    if not verify_password(current_password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect.",
        )
    user.password_hash = hash_password(new_password)
    _record_audit(
        db,
        action="password_changed",
        user_id=user.id,
        resource_type="user",
        resource_id=user.id,
    )
    db.commit()


def update_user_profile(db: Session, user: User, updates: dict) -> User:
    _ensure_profile_and_settings(db, user)
    db.flush()
    if "name" in updates and updates["name"] is not None:
        user.name = updates["name"].strip()
    if "avatar_url" in updates and updates["avatar_url"] is not None:
        user.avatar_url = updates["avatar_url"]

    profile = user.profile
    assert profile is not None
    for field in (
        "full_name",
        "avatar_url",
        "bio",
        "preferred_language",
        "preferred_model",
        "response_style",
    ):
        if field in updates and updates[field] is not None:
            setattr(profile, field, updates[field])

    if "preferred_model" in updates and updates["preferred_model"] and user.settings:
        user.settings.default_model = updates["preferred_model"]
    if "preferred_language" in updates and updates["preferred_language"] and user.settings:
        user.settings.preferred_language = updates["preferred_language"]

    db.commit()
    db.refresh(user)
    return user


def revoke_session(db: Session, user_id: str, session_id: str) -> None:
    session = (
        db.query(UserSession)
        .filter(UserSession.id == session_id, UserSession.user_id == user_id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found.")
    session.is_revoked = True
    db.commit()


def revoke_all_sessions(db: Session, user_id: str) -> int:
    count = (
        db.query(UserSession)
        .filter(UserSession.user_id == user_id, UserSession.is_revoked.is_(False))
        .update({"is_revoked": True})
    )
    db.commit()
    return count
