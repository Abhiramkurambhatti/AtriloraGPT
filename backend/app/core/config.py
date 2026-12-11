from __future__ import annotations

from functools import lru_cache
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    APP_NAME: str = "AtriloraGPT"
    COMPANY_NAME: str = "Atrilora Technologies"
    APP_VERSION: str = "2.0.0"
    DEBUG: bool = False
    FRONTEND_URL: str = "http://localhost:5173"

    # OpenRouter Configuration
    OPENROUTER_API_KEY: str = ""
    OPENROUTER_BASE_URL: str = "https://openrouter.ai/api/v1"
    DEFAULT_MODEL: str = "openrouter/free"
    OPENROUTER_APP_NAME: str = "AtriloraGPT"
    OPENROUTER_SITE_URL: str = "http://localhost:5173"
    REQUEST_TIMEOUT_SECONDS: float = 90.0

    # Google OAuth Configuration
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""
    GOOGLE_REDIRECT_URI: str = "http://localhost:5173/auth/google/callback"

    # Email / SMTP (optional; tokens are logged in dev if unconfigured)
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM_EMAIL: str = "noreply@atrilora.local"

    # Multimodal Provider Adapters (optional; configured per capability)
    OPENAI_API_KEY: str = ""
    IMAGE_PROVIDER_BASE_URL: str = "https://api.openai.com/v1"
    IMAGE_PROVIDER_API_KEY: str = ""
    IMAGE_DEFAULT_MODEL: str = "gpt-image-1"

    VIDEO_PROVIDER_BASE_URL: str = ""
    VIDEO_PROVIDER_API_KEY: str = ""
    VIDEO_DEFAULT_MODEL: str = ""

    AUDIO_PROVIDER_BASE_URL: str = "https://api.openai.com/v1"
    AUDIO_PROVIDER_API_KEY: str = ""
    STT_DEFAULT_MODEL: str = "whisper-1"
    TTS_DEFAULT_MODEL: str = "gpt-4o-mini-tts"

    # Object Storage (local by default; S3-compatible optional)
    STORAGE_PROVIDER: str = "local"
    MEDIA_STORAGE_DIR: str = "./media_storage"
    S3_BUCKET: str = ""
    S3_ENDPOINT_URL: str = ""
    S3_ACCESS_KEY_ID: str = ""
    S3_SECRET_ACCESS_KEY: str = ""

    # Database
    DATABASE_URL: str = "sqlite:///./atrilora_gpt.db"

    # Security & Auth
    SECRET_KEY: str = "dev-secret-key-change-me"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440  # 24 hours
    REMEMBER_ME_EXPIRE_MINUTES: int = 43200  # 30 days
    ALLOWED_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Rate limiting & Uploads
    RATE_LIMIT_REQUESTS_PER_MINUTE: int = 60
    MAX_UPLOAD_SIZE_MB: int = 25
    UPLOAD_DIR: str = "./uploads"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origins(self) -> List[str]:
        return [o.strip() for o in self.ALLOWED_ORIGINS.split(",") if o.strip()]

    @property
    def max_upload_bytes(self) -> int:
        return self.MAX_UPLOAD_SIZE_MB * 1024 * 1024


@lru_cache()
def get_settings() -> Settings:
    return Settings()
