from __future__ import annotations

from typing import List, Optional

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_current_user_and_session
from app.core.config import get_settings
from app.core.security import enforce_rate_limit
from app.db.session import get_db
from app.models import User, UserSession
from app.schemas.schemas import (
    ActionMessageResponse,
    AuthProvidersResponse,
    ChangePasswordRequest,
    ForgotPasswordRequest,
    GoogleAuthRequest,
    ResetPasswordRequest,
    SessionResponse,
    TokenResponse,
    UserLogin,
    UserProfileUpdate,
    UserRegister,
    UserResponse,
    VerifyEmailRequest,
)
from app.services.auth_service import (
    authenticate_google_user,
    authenticate_user,
    change_user_password,
    register_user,
    request_password_reset,
    resend_verification_email,
    reset_password_with_token,
    revoke_all_sessions,
    revoke_session,
    update_user_profile,
    verify_email_token,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


def _client_meta(request: Request) -> tuple[str, str]:
    ua = request.headers.get("user-agent", "")
    ip = request.client.host if request.client else ""
    return ua, ip


@router.get("/providers", response_model=AuthProvidersResponse)
def get_auth_providers() -> AuthProvidersResponse:
    settings = get_settings()
    return AuthProvidersResponse(
        google_enabled=bool(settings.GOOGLE_CLIENT_ID),
        google_client_id=settings.GOOGLE_CLIENT_ID or None,
        email_verification_enabled=True,
    )


@router.post("/register", response_model=TokenResponse, dependencies=[Depends(enforce_rate_limit)])
def register(
    payload: UserRegister,
    request: Request,
    db: Session = Depends(get_db),
) -> TokenResponse:
    ua, ip = _client_meta(request)
    user, session, token, _ = register_user(
        db,
        payload.email,
        payload.name,
        payload.password,
        user_agent=ua,
        ip_address=ip,
    )
    return TokenResponse(
        access_token=token,
        session_id=session.id,
        expires_at=session.expires_at,
        user=UserResponse.model_validate(user),
    )


@router.post("/login", response_model=TokenResponse, dependencies=[Depends(enforce_rate_limit)])
def login(
    payload: UserLogin,
    request: Request,
    db: Session = Depends(get_db),
) -> TokenResponse:
    ua, ip = _client_meta(request)
    user, session, token = authenticate_user(
        db,
        payload.email,
        payload.password,
        remember_me=payload.remember_me,
        user_agent=ua,
        ip_address=ip,
    )
    return TokenResponse(
        access_token=token,
        session_id=session.id,
        expires_at=session.expires_at,
        user=UserResponse.model_validate(user),
    )


@router.post("/google", response_model=TokenResponse, dependencies=[Depends(enforce_rate_limit)])
async def google_login(
    payload: GoogleAuthRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> TokenResponse:
    ua, ip = _client_meta(request)
    user, session, token = await authenticate_google_user(
        db,
        payload.id_token,
        remember_me=payload.remember_me,
        user_agent=ua,
        ip_address=ip,
    )
    return TokenResponse(
        access_token=token,
        session_id=session.id,
        expires_at=session.expires_at,
        user=UserResponse.model_validate(user),
    )


@router.post("/logout", response_model=ActionMessageResponse)
def logout(
    auth: tuple[User, Optional[str]] = Depends(get_current_user_and_session),
    db: Session = Depends(get_db),
) -> ActionMessageResponse:
    user, session_id = auth
    if session_id:
        revoke_session(db, user.id, session_id)
    return ActionMessageResponse(message="Signed out successfully.")


@router.post("/logout-all", response_model=ActionMessageResponse)
def logout_all(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ActionMessageResponse:
    count = revoke_all_sessions(db, current_user.id)
    return ActionMessageResponse(message=f"Revoked {count} active session(s).")


@router.get("/sessions", response_model=List[SessionResponse])
def list_sessions(
    auth: tuple[User, Optional[str]] = Depends(get_current_user_and_session),
    db: Session = Depends(get_db),
) -> List[SessionResponse]:
    user, current_session_id = auth
    rows = (
        db.query(UserSession)
        .filter(UserSession.user_id == user.id)
        .order_by(UserSession.last_active_at.desc())
        .limit(20)
        .all()
    )
    result: List[SessionResponse] = []
    for row in rows:
        item = SessionResponse.model_validate(row)
        item.is_current = row.id == current_session_id
        result.append(item)
    return result


@router.delete("/sessions/{session_id}", response_model=ActionMessageResponse)
def delete_session(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ActionMessageResponse:
    revoke_session(db, current_user.id, session_id)
    return ActionMessageResponse(message="Session revoked.")


@router.post("/verify-email", response_model=UserResponse)
def verify_email(
    payload: VerifyEmailRequest,
    db: Session = Depends(get_db),
) -> UserResponse:
    user = verify_email_token(db, payload.token)
    return UserResponse.model_validate(user)


@router.post("/resend-verification", response_model=ActionMessageResponse)
def resend_verification(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ActionMessageResponse:
    if current_user.email_verified:
        return ActionMessageResponse(message="Email is already verified.")
    resend_verification_email(db, current_user)
    return ActionMessageResponse(
        message="Verification link generated. Check your email (or server logs if SMTP is not configured)."
    )


@router.post("/forgot-password", response_model=ActionMessageResponse, dependencies=[Depends(enforce_rate_limit)])
def forgot_password(
    payload: ForgotPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> ActionMessageResponse:
    _, ip = _client_meta(request)
    request_password_reset(db, payload.email, ip_address=ip)
    return ActionMessageResponse(
        message="If an account exists for that email, a password reset link has been issued."
    )


@router.post("/reset-password", response_model=ActionMessageResponse, dependencies=[Depends(enforce_rate_limit)])
def reset_password(
    payload: ResetPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
) -> ActionMessageResponse:
    _, ip = _client_meta(request)
    reset_password_with_token(db, payload.token, payload.new_password, ip_address=ip)
    return ActionMessageResponse(message="Password has been reset. Please sign in.")


@router.post("/change-password", response_model=ActionMessageResponse)
def change_password(
    payload: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ActionMessageResponse:
    change_user_password(db, current_user, payload.current_password, payload.new_password)
    return ActionMessageResponse(message="Password updated successfully.")


@router.get("/me", response_model=UserResponse)
def me(current_user: User = Depends(get_current_user)) -> UserResponse:
    return UserResponse.model_validate(current_user)


@router.patch("/profile", response_model=UserResponse)
def update_profile(
    payload: UserProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserResponse:
    updated = update_user_profile(db, current_user, payload.model_dump(exclude_unset=True))
    return UserResponse.model_validate(updated)
