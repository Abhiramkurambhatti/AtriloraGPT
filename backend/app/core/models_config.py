from __future__ import annotations

import re
from typing import Dict, List, TypedDict


class CuratedModelConfig(TypedDict):
    id: str
    name: str
    provider: str
    context_length: int
    specialty: str
    description: str
    is_free: bool


CURATED_FREE_MODELS: List[CuratedModelConfig] = [
    {
        "id": "openrouter/free",
        "name": "OpenRouter Free Router",
        "provider": "OpenRouter",
        "context_length": 200000,
        "specialty": "Auto Router / Fallback",
        "description": "Default OpenRouter free router that selects an available free model automatically.",
        "is_free": True,
    },
    {
        "id": "nvidia/nemotron-3-ultra-550b-a55b:free",
        "name": "NVIDIA Nemotron 3 Ultra",
        "provider": "NVIDIA",
        "context_length": 1000000,
        "specialty": "Reasoning & Deep Analysis",
        "description": "High-capacity reasoning model ideal for complex logic, math, and multi-step problem solving.",
        "is_free": True,
    },
    {
        "id": "recursive/flint-v1.1:free",
        "name": "Flint 1.1",
        "provider": "Recursive",
        "context_length": 262144,
        "specialty": "Coding & Debugging",
        "description": "Specialized software engineering model for code generation, debugging, and code review.",
        "is_free": True,
    },
    {
        "id": "google/gemma-4-26b-a4b-it:free",
        "name": "Gemma 4 26B A4B",
        "provider": "Google",
        "context_length": 262144,
        "specialty": "General Conversations",
        "description": "Fast, balanced instruction model for general technical Q&A and explanations.",
        "is_free": True,
    },
    {
        "id": "particle-ai/particle-1:free",
        "name": "Particle-1",
        "provider": "Particle AI",
        "context_length": 1048576,
        "specialty": "Agentic Coding",
        "description": "Long-context agentic coding model suited for architecture, refactoring, and multi-file tasks.",
        "is_free": True,
    },
    {
        "id": "meta/muse-ember-1.1:free",
        "name": "Muse Ember 1.1",
        "provider": "Meta",
        "context_length": 1048576,
        "specialty": "Fast Execution Tasks",
        "description": "Lightweight, responsive model for quick snippets, formatting, and concise tasks.",
        "is_free": True,
    },
]

CURATED_MODEL_MAP: Dict[str, CuratedModelConfig] = {
    m["id"]: m for m in CURATED_FREE_MODELS
}

FREE_FALLBACK_CHAIN: List[str] = [
    "openrouter/free",
    "google/gemma-4-26b-a4b-it:free",
    "recursive/flint-v1.1:free",
    "nvidia/nemotron-3-ultra-550b-a55b:free",
]

MODE_SYSTEM_INSTRUCTIONS: Dict[str, str] = {
    "auto": (
        "Analyze the user's request carefully and provide the clearest, most accurate "
        "software engineering or general response."
    ),
    "chat": (
        "Mode: General Chat. Be conversational, clear, and helpful while maintaining "
        "technical precision."
    ),
    "coding": (
        "Mode: Coding. Focus on clean, idiomatic, production-ready code with proper "
        "types, error handling, and concise usage notes."
    ),
    "debugging": (
        "Mode: Debugging. Identify the root cause of bugs, explain why the failure occurs, "
        "and provide a minimal, verified fix."
    ),
    "problem_solving": (
        "Mode: Problem Solving (DSA). Provide problem understanding, brute-force vs optimal "
        "approach, time/space complexity, edge cases, and final working code."
    ),
    "reasoning": (
        "Mode: Reasoning. Think step-by-step, verify assumptions, compare trade-offs, and "
        "present a rigorous, well-justified conclusion."
    ),
    "code_review": (
        "Mode: Code Review. Audit for bugs, security vulnerabilities, performance bottlenecks, "
        "maintainability issues, and suggest concrete improvements."
    ),
}

_AGENTIC_KEYWORDS = re.compile(
    r"\b(architect|architecture|microservice|refactor|multi-file|agent|workflow|pipeline|migrate|full.?stack|system design)\b",
    re.IGNORECASE,
)
_CODING_KEYWORDS = re.compile(
    r"\b(code|function|class|api|endpoint|bug|debug|error|exception|stack trace|sql|python|typescript|javascript|react|fastapi|java|cpp|golang|rust|test|unit test)\b",
    re.IGNORECASE,
)
_REASONING_KEYWORDS = re.compile(
    r"\b(why|prove|proof|algorithm|complexity|big-o|dsa|leetcode|dynamic programming|graph|optimize|trade-off|compare|analyze|math)\b",
    re.IGNORECASE,
)


def select_auto_model(mode: str, prompt: str) -> str:
    """Route a task to the optimal free model based on mode and prompt characteristics."""
    if mode in ("reasoning", "problem_solving"):
        return "nvidia/nemotron-3-ultra-550b-a55b:free"
    if mode in ("coding", "debugging", "code_review"):
        if _AGENTIC_KEYWORDS.search(prompt):
            return "particle-ai/particle-1:free"
        return "recursive/flint-v1.1:free"
    if mode == "chat":
        return "google/gemma-4-26b-a4b-it:free"

    # Auto mode: inspect prompt intent
    if _AGENTIC_KEYWORDS.search(prompt):
        return "particle-ai/particle-1:free"
    if _REASONING_KEYWORDS.search(prompt):
        return "nvidia/nemotron-3-ultra-550b-a55b:free"
    if _CODING_KEYWORDS.search(prompt):
        return "recursive/flint-v1.1:free"
    if len(prompt.strip()) <= 80:
        return "meta/muse-ember-1.1:free"
    return "google/gemma-4-26b-a4b-it:free"
