from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field


# --- Auth ---
class UserRegister(BaseModel):
    email: str = Field(..., min_length=3, max_length=255)
    name: str = Field(..., min_length=1, max_length=120)
    password: str = Field(..., min_length=6, max_length=128)


class UserLogin(BaseModel):
    email: str
    password: str
    remember_me: bool = False


class GoogleAuthRequest(BaseModel):
    id_token: str = Field(..., min_length=10)
    remember_me: bool = True


class ForgotPasswordRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=255)


class ResetPasswordRequest(BaseModel):
    token: str = Field(..., min_length=10)
    new_password: str = Field(..., min_length=6, max_length=128)


class VerifyEmailRequest(BaseModel):
    token: str = Field(..., min_length=10)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=6, max_length=128)


class UserProfileResponse(BaseModel):
    full_name: str
    avatar_url: Optional[str] = None
    bio: str = ""
    preferred_language: str = "en"
    preferred_model: str = "openrouter/free"
    response_style: str = "balanced"

    model_config = {"from_attributes": True}


class UserProfileUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=120)
    full_name: Optional[str] = Field(default=None, max_length=120)
    avatar_url: Optional[str] = Field(default=None, max_length=500)
    bio: Optional[str] = Field(default=None, max_length=1000)
    preferred_language: Optional[str] = Field(default=None, max_length=20)
    preferred_model: Optional[str] = Field(default=None, max_length=150)
    response_style: Optional[Literal["concise", "balanced", "detailed", "technical"]] = None


class UserResponse(BaseModel):
    id: str
    email: str
    name: str
    avatar_url: Optional[str] = None
    auth_provider: str = "local"
    email_verified: bool = False
    role: str = "user"
    last_login_at: Optional[datetime] = None
    created_at: datetime
    profile: Optional[UserProfileResponse] = None

    model_config = {"from_attributes": True}


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    session_id: Optional[str] = None
    expires_at: Optional[datetime] = None
    user: UserResponse


class SessionResponse(BaseModel):
    id: str
    user_agent: str
    ip_address: str
    remember_me: bool
    is_revoked: bool
    expires_at: datetime
    last_active_at: datetime
    created_at: datetime
    is_current: bool = False

    model_config = {"from_attributes": True}


class AuthProvidersResponse(BaseModel):
    google_enabled: bool
    google_client_id: Optional[str] = None
    email_verification_enabled: bool = True


class ActionMessageResponse(BaseModel):
    message: str
    detail: Optional[str] = None


# --- Conversations & Messages ---
class MessageResponse(BaseModel):
    id: str
    conversation_id: str
    role: str
    content: str
    model: Optional[str] = None
    token_count: int = 0
    created_at: datetime

    model_config = {"from_attributes": True}


AppMode = Literal[
    "auto",
    "chat",
    "coding",
    "debugging",
    "problem_solving",
    "reasoning",
    "code_review",
    "workspace",
]


class ConversationCreate(BaseModel):
    title: str = Field(default="New Chat", max_length=255)
    model: str = Field(default="openrouter/free", max_length=150)
    mode: AppMode = "chat"
    system_prompt: Optional[str] = None


class ConversationUpdate(BaseModel):
    title: Optional[str] = Field(default=None, max_length=255)
    model: Optional[str] = Field(default=None, max_length=150)
    system_prompt: Optional[str] = None


class ConversationSummary(BaseModel):
    id: str
    title: str
    model: str
    mode: str
    is_pinned: bool = False
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class ConversationDetail(ConversationSummary):
    system_prompt: Optional[str] = None
    messages: List[MessageResponse] = []


# --- Chat ---
class ChatRequest(BaseModel):
    conversation_id: Optional[str] = None
    message: str = Field(..., min_length=1, max_length=50000)
    model: Optional[str] = None
    mode: AppMode = "chat"
    auto_route: bool = False
    system_prompt: Optional[str] = None
    temperature: Optional[float] = Field(default=None, ge=0.0, le=2.0)
    max_tokens: Optional[int] = Field(default=None, ge=64, le=16384)
    attachment_ids: List[str] = []


class ChatResponse(BaseModel):
    conversation_id: str
    user_message: MessageResponse
    assistant_message: MessageResponse
    model: str
    usage: Dict[str, int] = {}


class RegenerateRequest(BaseModel):
    conversation_id: str
    model: Optional[str] = None


class EditMessageRequest(BaseModel):
    conversation_id: str
    message_id: str
    new_content: str = Field(..., min_length=1, max_length=50000)
    model: Optional[str] = None


# --- Models ---
class AIModelInfo(BaseModel):
    id: str
    name: str
    provider: str = "OpenRouter"
    specialty: str = ""
    description: str = ""
    context_length: Optional[int] = None
    is_free: bool = False
    is_available: bool = True
    is_featured: bool = False


# --- Code Assistant & Problem Solving ---
CodeAction = Literal[
    "generate",
    "explain",
    "debug",
    "fix",
    "optimize",
    "refactor",
    "test",
    "review",
    "convert",
    "explain_error",
]


class CodeAssistantRequest(BaseModel):
    code: str = Field(default="", max_length=100000)
    language: str = Field(default="python", max_length=50)
    target_language: Optional[str] = Field(default=None, max_length=50)
    instructions: str = Field(default="", max_length=20000)
    error_message: str = Field(default="", max_length=20000)
    model: Optional[str] = None
    stream: bool = False


class CodeAssistantResponse(BaseModel):
    action: str
    model: str
    result: str
    language: str
    usage: Dict[str, int] = {}


class ProblemSolveRequest(BaseModel):
    problem: str = Field(..., min_length=3, max_length=30000)
    language: str = Field(default="python", max_length=50)
    difficulty: Optional[str] = Field(default=None, max_length=30)
    model: Optional[str] = None


class ProblemSolveResponse(BaseModel):
    model: str
    language: str
    result: str
    usage: Dict[str, int] = {}


# --- Files ---
class AttachmentResponse(BaseModel):
    id: str
    filename: str
    content_type: str
    size_bytes: int
    extracted_text: str
    created_at: datetime

    model_config = {"from_attributes": True}


# --- Settings & Usage ---
class UserSettingsUpdate(BaseModel):
    default_model: Optional[str] = Field(default=None, max_length=150)
    theme: Optional[Literal["dark", "light"]] = None
    preferred_language: Optional[str] = Field(default=None, max_length=20)
    response_preferences: Optional[str] = Field(default=None, max_length=2000)
    system_instructions: Optional[str] = Field(default=None, max_length=10000)
    remember_model: Optional[bool] = None
    temperature: Optional[float] = Field(default=None, ge=0.0, le=2.0)
    max_tokens: Optional[int] = Field(default=None, ge=64, le=16384)


class UserSettingsResponse(BaseModel):
    default_model: str
    theme: str
    preferred_language: str = "en"
    response_preferences: str = ""
    system_instructions: str
    remember_model: bool = True
    temperature: float
    max_tokens: int

    model_config = {"from_attributes": True}


class UsageSummaryResponse(BaseModel):
    total_requests: int
    total_prompt_tokens: int
    total_completion_tokens: int
    total_tokens: int
    per_model: List[Dict[str, Any]] = []
    recent_logs: List[Dict[str, Any]] = []


# --- Dashboard ---
class DashboardMediaItem(BaseModel):
    id: str
    title: str
    subtitle: str = ""
    media_type: str
    created_at: datetime


class DashboardStats(BaseModel):
    total_conversations: int
    total_messages: int
    total_files: int
    total_images: int
    total_videos: int
    total_audio: int
    total_tokens: int


class DashboardResponse(BaseModel):
    user: UserResponse
    stats: DashboardStats
    recent_conversations: List[ConversationSummary] = []
    recent_images: List[DashboardMediaItem] = []
    recent_videos: List[DashboardMediaItem] = []
    recent_audio: List[DashboardMediaItem] = []
    recent_documents: List[DashboardMediaItem] = []
    capabilities: Dict[str, bool] = {}
