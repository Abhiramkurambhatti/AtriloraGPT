from __future__ import annotations

from functools import lru_cache
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    APP_NAME: str = "AtriloraGPT"
    COMPANY_NAME: str = "Atrilora Technologies"
    APP_VERSION: str = "1.0.0"
    DEBUG: bool = False

    # OpenRouter Configuration
    OPENROUTER_API_KEY: str = ""
    OPENROUTER_BASE_URL: str = "https://openrouter.ai/api/v1"
    DEFAULT_MODEL: str = "openrouter/free"
    OPENROUTER_APP_NAME: str = "AtriloraGPT"
    OPENROUTER_SITE_URL: str = "http://localhost:5173"
    REQUEST_TIMEOUT_SECONDS: float = 90.0

    # Database
    DATABASE_URL: str = "sqlite:///./atrilora_gpt.db"

    # Security & Auth
    SECRET_KEY: str = "dev-secret-key-change-me"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 10080
    ALLOWED_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Rate limiting & Uploads
    RATE_LIMIT_REQUESTS_PER_MINUTE: int = 60
    MAX_UPLOAD_SIZE_MB: int = 5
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
