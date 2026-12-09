from __future__ import annotations

import time
from typing import Any, AsyncGenerator, Dict, List, Optional, Tuple

import httpx
from fastapi import HTTPException, status
from openai import APIConnectionError, APIError, APITimeoutError, AsyncOpenAI, RateLimitError

from app.core.config import get_settings
from app.core.logging import logger
from app.core.models_config import (
    CURATED_FREE_MODELS,
    CURATED_MODEL_MAP,
    FREE_FALLBACK_CHAIN,
)
from app.schemas.schemas import AIModelInfo


def _infer_provider(model_id: str) -> str:
    if model_id in CURATED_MODEL_MAP:
        return CURATED_MODEL_MAP[model_id]["provider"]
    prefix = model_id.split("/", 1)[0] if "/" in model_id else "OpenRouter"
    return prefix.replace("-", " ").title()


class OpenRouterService:
    """Client wrapper for OpenRouter's OpenAI-compatible API with free-model guardrails."""

    def __init__(self) -> None:
        self._models_cache: Optional[List[AIModelInfo]] = None
        self._live_model_ids: set[str] = set()
        self._models_cache_ts: float = 0.0
        self._cache_ttl_seconds: float = 300.0

    def _get_client(self) -> AsyncOpenAI:
        settings = get_settings()
        if not settings.OPENROUTER_API_KEY:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="OPENROUTER_API_KEY is not configured on the server.",
            )
        return AsyncOpenAI(
            api_key=settings.OPENROUTER_API_KEY,
            base_url=settings.OPENROUTER_BASE_URL,
            timeout=settings.REQUEST_TIMEOUT_SECONDS,
            default_headers={
                "HTTP-Referer": settings.OPENROUTER_SITE_URL,
                "X-Title": settings.OPENROUTER_APP_NAME,
            },
        )

    def _curated_fallback_list(self, live_map: Optional[Dict[str, Dict[str, Any]]] = None) -> List[AIModelInfo]:
        result: List[AIModelInfo] = []
        for cfg in CURATED_FREE_MODELS:
            live = live_map.get(cfg["id"]) if live_map else None
            is_available = (cfg["id"] in live_map) if live_map is not None else True
            ctx = (live.get("context_length") if live else None) or cfg["context_length"]
            result.append(
                AIModelInfo(
                    id=cfg["id"],
                    name=cfg["name"],
                    provider=cfg["provider"],
                    specialty=cfg["specialty"],
                    description=cfg["description"],
                    context_length=ctx,
                    is_free=True,
                    is_available=is_available,
                    is_featured=True,
                )
            )
        return result

    async def list_models(self, force_refresh: bool = False) -> List[AIModelInfo]:
        """Fetch available models from OpenRouter API, prioritizing the 6 curated free models."""
        now = time.monotonic()
        if (
            not force_refresh
            and self._models_cache is not None
            and (now - self._models_cache_ts) < self._cache_ttl_seconds
        ):
            return self._models_cache

        settings = get_settings()
        try:
            headers = {}
            if settings.OPENROUTER_API_KEY:
                headers["Authorization"] = f"Bearer {settings.OPENROUTER_API_KEY}"
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.get(
                    f"{settings.OPENROUTER_BASE_URL}/models", headers=headers
                )
                resp.raise_for_status()
                payload = resp.json()

            raw_models = payload.get("data", [])
            live_map: Dict[str, Dict[str, Any]] = {
                item["id"]: item for item in raw_models if item.get("id")
            }
            self._live_model_ids = set(live_map.keys())

            models: List[AIModelInfo] = self._curated_fallback_list(live_map)
            seen_ids = {m.id for m in models}

            extra_free: List[AIModelInfo] = []
            for item in raw_models:
                model_id = item.get("id")
                if not model_id or model_id in seen_ids:
                    continue
                pricing = item.get("pricing") or {}
                prompt_price = str(pricing.get("prompt", "1"))
                completion_price = str(pricing.get("completion", "1"))
                is_free = (
                    model_id.endswith(":free")
                    or model_id == "openrouter/free"
                    or (prompt_price == "0" and completion_price == "0")
                )
                if not is_free:
                    continue
                seen_ids.add(model_id)
                extra_free.append(
                    AIModelInfo(
                        id=model_id,
                        name=item.get("name") or model_id,
                        provider=_infer_provider(model_id),
                        specialty="Community Free Model",
                        description=(item.get("description") or "")[:200],
                        context_length=item.get("context_length"),
                        is_free=True,
                        is_available=True,
                        is_featured=False,
                    )
                )

            extra_free.sort(key=lambda m: m.name.lower())
            models.extend(extra_free[:60])
            self._models_cache = models
            self._models_cache_ts = now
            return models
        except Exception as exc:
            logger.warning("Failed to fetch models from OpenRouter, using curated list: %s", exc)
            return self._curated_fallback_list(None)

    def is_free_model(self, model_id: str) -> bool:
        if model_id in CURATED_MODEL_MAP or model_id.endswith(":free") or model_id == "openrouter/free":
            return True
        if self._models_cache:
            for m in self._models_cache:
                if m.id == model_id:
                    return m.is_free
        return False

    async def verify_model_available(self, model_id: str) -> bool:
        """Verify model availability from OpenRouter's live model catalog."""
        if not self._models_cache:
            await self.list_models()
        if not self._live_model_ids:
            return True
        return model_id in self._live_model_ids

    def _build_free_candidates(self, primary_model: str) -> List[str]:
        """Build ordered fallback list containing ONLY free models."""
        candidates: List[str] = [primary_model]
        for fb in FREE_FALLBACK_CHAIN:
            if fb not in candidates and self.is_free_model(fb):
                candidates.append(fb)
        return candidates

    async def chat_completion(
        self,
        messages: List[Dict[str, str]],
        model: Optional[str] = None,
        temperature: float = 0.4,
        max_tokens: int = 4096,
    ) -> Tuple[str, str, Dict[str, int]]:
        """Execute a non-streaming completion with free-only fallback."""
        settings = get_settings()
        target_model = model or settings.DEFAULT_MODEL
        client = self._get_client()

        candidates = self._build_free_candidates(target_model)
        last_error: Optional[str] = None

        for idx, candidate in enumerate(candidates):
            if idx == 0 and not await self.verify_model_available(candidate):
                logger.warning("Model %s is currently unavailable on OpenRouter; trying free fallback.", candidate)
                last_error = f"Model '{candidate}' is currently unavailable."
                continue

            try:
                response = await client.chat.completions.create(
                    model=candidate,
                    messages=messages,  # type: ignore[arg-type]
                    temperature=temperature,
                    max_tokens=max_tokens,
                )
                content = ""
                if response.choices and response.choices[0].message:
                    content = response.choices[0].message.content or ""
                usage_dict = {
                    "prompt_tokens": getattr(response.usage, "prompt_tokens", 0) or 0,
                    "completion_tokens": getattr(response.usage, "completion_tokens", 0) or 0,
                    "total_tokens": getattr(response.usage, "total_tokens", 0) or 0,
                }
                used_model = response.model or candidate
                return content, used_model, usage_dict
            except RateLimitError:
                last_error = f"Free model '{candidate}' reached its rate/usage limit."
                logger.warning("%s Trying next free fallback...", last_error)
            except APITimeoutError:
                last_error = f"Model '{candidate}' timed out."
                logger.warning("%s Trying next free fallback...", last_error)
            except (APIConnectionError, APIError) as exc:
                last_error = f"Model '{candidate}' returned an upstream error."
                logger.warning("OpenRouter error on %s: %s", candidate, exc)

        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=last_error or "All configured free models are temporarily unavailable. Please try again shortly.",
        )

    async def stream_chat_completion(
        self,
        messages: List[Dict[str, str]],
        model: Optional[str] = None,
        temperature: float = 0.4,
        max_tokens: int = 4096,
    ) -> AsyncGenerator[Dict[str, Any], None]:
        """Stream completion chunks with free-only fallback and usage-limit notices."""
        settings = get_settings()
        target_model = model or settings.DEFAULT_MODEL
        client = self._get_client()

        candidates = self._build_free_candidates(target_model)
        last_error: Optional[str] = None

        for idx, candidate in enumerate(candidates):
            if idx == 0 and not await self.verify_model_available(candidate):
                last_error = f"'{candidate}' is currently unavailable; switched to free fallback."
                continue

            if idx > 0 and last_error:
                yield {
                    "type": "notice",
                    "notice": f"{last_error} Using free fallback '{candidate}'.",
                    "model": candidate,
                }

            try:
                stream = await client.chat.completions.create(
                    model=candidate,
                    messages=messages,  # type: ignore[arg-type]
                    temperature=temperature,
                    max_tokens=max_tokens,
                    stream=True,
                )
                used_model = candidate
                emitted_any = False
                async for chunk in stream:
                    if getattr(chunk, "model", None):
                        used_model = chunk.model
                    if chunk.choices:
                        delta = chunk.choices[0].delta
                        if delta and delta.content:
                            emitted_any = True
                            yield {"type": "delta", "content": delta.content, "model": used_model}
                if emitted_any:
                    yield {"type": "done", "model": used_model}
                    return
                last_error = f"'{candidate}' returned an empty response"
            except RateLimitError:
                last_error = f"Free model '{candidate}' reached its usage limit."
                logger.warning("%s", last_error)
            except APITimeoutError:
                last_error = f"Model '{candidate}' timed out."
                logger.warning("%s", last_error)
            except (APIConnectionError, APIError) as exc:
                last_error = f"Model '{candidate}' encountered an upstream error."
                logger.warning("Streaming error on %s: %s", candidate, exc)

        yield {
            "type": "error",
            "error": last_error or "All free models reached their usage limits or are unavailable. Please wait a moment and retry.",
        }


openrouter_service = OpenRouterService()
