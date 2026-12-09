from __future__ import annotations

from typing import Dict, Optional, Tuple

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import User
from app.schemas.schemas import CodeAction
from app.services.chat_service import estimate_tokens, get_user_preferences, record_usage
from app.services.openrouter_service import openrouter_service

ACTION_PROMPTS: Dict[str, str] = {
    "generate": (
        "Generate clean, idiomatic, production-ready {language} code for the following requirements. "
        "Include a fenced ```{language} code block and concise usage notes."
    ),
    "explain": (
        "Explain the following {language} code line-by-line and section-by-section, "
        "highlighting its purpose, control flow, and key constructs."
    ),
    "debug": (
        "Analyze the following {language} code (and any error details) to identify all bugs, "
        "edge-case failures, and root causes. Provide the corrected code in a ```{language} block."
    ),
    "fix": (
        "Fix all syntax, logic, and runtime issues in the following {language} code. "
        "Return the complete corrected code in a ```{language} block followed by a summary of fixes."
    ),
    "optimize": (
        "Optimize the following {language} code for better time/space complexity, performance, "
        "and readability. Provide the optimized ```{language} code and explain the improvements."
    ),
    "refactor": (
        "Refactor the following {language} code to improve modularity, naming, error handling, "
        "and maintainability without changing external behavior. Return a ```{language} block."
    ),
    "test": (
        "Generate comprehensive unit tests for the following {language} code, covering normal cases, "
        "boundary conditions, and error/edge cases. Return runnable test code in a ```{language} block."
    ),
    "review": (
        "Perform a senior-engineer code review of the following {language} code. "
        "Check for bugs, security vulnerabilities, race conditions, anti-patterns, and maintainability."
    ),
    "convert": (
        "Convert the following {language} code into idiomatic {target_language}. "
        "Preserve all behavior and edge-case handling. Return the result in a ```{target_language} block."
    ),
    "explain_error": (
        "Explain the following compiler/runtime error or stack trace in {language} context. "
        "Identify the root cause and show how to fix it with a concrete code example."
    ),
}

PROBLEM_SOLVING_SYSTEM_PROMPT = (
    "You are AtriloraGPT Problem-Solving Mode, an expert algorithms and system design mentor. "
    "Structure every solution clearly with these exact sections:\n"
    "1. **Problem Understanding**\n"
    "2. **Clarification of Requirements & Constraints**\n"
    "3. **Brute-Force Solution** (approach + complexity)\n"
    "4. **Optimized Solution** (key insight + algorithm)\n"
    "5. **Time Complexity & Space Complexity**\n"
    "6. **Edge Cases**\n"
    "7. **Step-by-Step Explanation**\n"
    "8. **Final Working Code** (in a clean fenced code block in the requested language)"
)


async def run_code_action(
    db: Session,
    user: User,
    action: CodeAction,
    code: str,
    language: str,
    target_language: Optional[str] = None,
    instructions: str = "",
    error_message: str = "",
    model: Optional[str] = None,
) -> Tuple[str, str, Dict[str, int]]:
    prefs = get_user_preferences(db, user)
    target_model = model or prefs.default_model or get_settings().DEFAULT_MODEL
    tgt_lang = target_language or "typescript"

    template = ACTION_PROMPTS[action]
    directive = template.format(language=language, target_language=tgt_lang)

    user_sections = [directive]
    if instructions.strip():
        user_sections.append(f"Additional Instructions:\n{instructions.strip()}")
    if error_message.strip():
        user_sections.append(f"Error / Stack Trace:\n```\n{error_message.strip()}\n```")
    if code.strip():
        user_sections.append(f"Source Code ({language}):\n```{language}\n{code}\n```")

    messages = [
        {
            "role": "system",
            "content": (
                "You are AtriloraGPT's AI Coding Assistant by Atrilora Technologies. "
                "Be precise, thorough, and output clean Markdown with syntax-highlighted code blocks."
            ),
        },
        {"role": "user", "content": "\n\n".join(user_sections)},
    ]

    result, used_model, usage = await openrouter_service.chat_completion(
        messages=messages,
        model=target_model,
        temperature=0.25,
        max_tokens=prefs.max_tokens,
    )

    record_usage(
        db,
        user.id,
        None,
        f"/api/code/{action}",
        used_model,
        usage.get("prompt_tokens") or estimate_tokens(code + instructions),
        usage.get("completion_tokens") or estimate_tokens(result),
    )
    return result, used_model, usage


async def run_problem_solve(
    db: Session,
    user: User,
    problem: str,
    language: str = "python",
    difficulty: Optional[str] = None,
    model: Optional[str] = None,
) -> Tuple[str, str, Dict[str, int]]:
    prefs = get_user_preferences(db, user)
    target_model = model or prefs.default_model or get_settings().DEFAULT_MODEL

    diff_line = f"Target Difficulty: {difficulty}\n" if difficulty else ""
    user_prompt = (
        f"Preferred Language: {language}\n"
        f"{diff_line}\n"
        f"Problem Statement:\n{problem}"
    )

    messages = [
        {"role": "system", "content": PROBLEM_SOLVING_SYSTEM_PROMPT},
        {"role": "user", "content": user_prompt},
    ]

    result, used_model, usage = await openrouter_service.chat_completion(
        messages=messages,
        model=target_model,
        temperature=0.3,
        max_tokens=prefs.max_tokens,
    )

    record_usage(
        db,
        user.id,
        None,
        "/api/code/problem-solve",
        used_model,
        usage.get("prompt_tokens") or estimate_tokens(problem),
        usage.get("completion_tokens") or estimate_tokens(result),
    )
    return result, used_model, usage
