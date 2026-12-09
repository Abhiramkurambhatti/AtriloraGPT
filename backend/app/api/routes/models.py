from __future__ import annotations

from typing import List

from fastapi import APIRouter, Query

from app.schemas.schemas import AIModelInfo
from app.services.openrouter_service import openrouter_service

router = APIRouter(prefix="/api/models", tags=["Models"])


@router.get("", response_model=List[AIModelInfo])
async def get_models(
    refresh: bool = Query(default=False, description="Force refresh model list from OpenRouter"),
) -> List[AIModelInfo]:
    return await openrouter_service.list_models(force_refresh=refresh)
