from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import inspect, text

from app.api.routes import (
    auth,
    chat,
    code,
    conversations,
    dashboard,
    files,
    media_files,
    models,
    settings as settings_routes,
    studios,
)
from app.core.config import get_settings
from app.core.logging import logger
from app.db.base import Base
from app.db.session import engine

app_settings = get_settings()


def _ensure_v2_columns() -> None:
    """Safely add 2.0 columns to existing v1 tables if Alembic wasn't run on deploy."""
    inspector = inspect(engine)
    existing_tables = set(inspector.get_table_names())
    alterations: list[tuple[str, str, str]] = [
        ("users", "avatar_url", "VARCHAR(500)"),
        ("users", "auth_provider", "VARCHAR(30) NOT NULL DEFAULT 'local'"),
        ("users", "google_sub", "VARCHAR(255)"),
        ("users", "email_verified", "BOOLEAN NOT NULL DEFAULT FALSE"),
        ("users", "role", "VARCHAR(30) NOT NULL DEFAULT 'user'"),
        ("users", "last_login_at", "TIMESTAMP"),
        ("users", "updated_at", "TIMESTAMP"),
        ("user_settings", "preferred_language", "VARCHAR(20) NOT NULL DEFAULT 'en'"),
        ("user_settings", "response_preferences", "TEXT NOT NULL DEFAULT ''"),
        ("user_settings", "remember_model", "BOOLEAN NOT NULL DEFAULT TRUE"),
    ]
    with engine.begin() as conn:
        for table, col, ddl in alterations:
            if table not in existing_tables:
                continue
            cols = {c["name"] for c in inspector.get_columns(table)}
            if col not in cols:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {col} {ddl}"))


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    _ensure_v2_columns()
    logger.info(
        "Started %s v%s (default_model=%s)",
        app_settings.APP_NAME,
        app_settings.APP_VERSION,
        app_settings.DEFAULT_MODEL,
    )
    yield


app = FastAPI(
    title="AtriloraGPT API",
    description="Personal AI Software Engineering & Problem-Solving Platform by Atrilora Technologies",
    version=app_settings.APP_VERSION,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=app_settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(dashboard.router)
app.include_router(chat.router)
app.include_router(conversations.router)
app.include_router(models.router)
app.include_router(code.router)
app.include_router(files.router)
app.include_router(media_files.router)
app.include_router(studios.router)
app.include_router(settings_routes.router)


@app.get("/health", tags=["Health"])
def health_check() -> dict:
    return {
        "status": "ok",
        "service": app_settings.APP_NAME,
        "company": app_settings.COMPANY_NAME,
        "default_model": app_settings.DEFAULT_MODEL,
        "openrouter_configured": bool(app_settings.OPENROUTER_API_KEY),
    }
