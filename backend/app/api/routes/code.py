from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.security import enforce_rate_limit
from app.db.session import get_db
from app.models import User
from app.schemas.schemas import (
    CodeAction,
    CodeAssistantRequest,
    CodeAssistantResponse,
    ProblemSolveRequest,
    ProblemSolveResponse,
)
from app.services.code_service import run_code_action, run_problem_solve

router = APIRouter(prefix="/api/code", tags=["Code Assistant"])


async def _handle_action(
    action: CodeAction,
    payload: CodeAssistantRequest,
    db: Session,
    user: User,
) -> CodeAssistantResponse:
    result, used_model, usage = await run_code_action(
        db=db,
        user=user,
        action=action,
        code=payload.code,
        language=payload.language,
        target_language=payload.target_language,
        instructions=payload.instructions,
        error_message=payload.error_message,
        model=payload.model,
    )
    return CodeAssistantResponse(
        action=action,
        model=used_model,
        result=result,
        language=payload.target_language if action == "convert" and payload.target_language else payload.language,
        usage=usage,
    )


@router.post("/generate", response_model=CodeAssistantResponse, dependencies=[Depends(enforce_rate_limit)])
async def generate_code(
    payload: CodeAssistantRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> CodeAssistantResponse:
    return await _handle_action("generate", payload, db, current_user)


@router.post("/explain", response_model=CodeAssistantResponse, dependencies=[Depends(enforce_rate_limit)])
async def explain_code(
    payload: CodeAssistantRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> CodeAssistantResponse:
    return await _handle_action("explain", payload, db, current_user)


@router.post("/debug", response_model=CodeAssistantResponse, dependencies=[Depends(enforce_rate_limit)])
async def debug_code(
    payload: CodeAssistantRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> CodeAssistantResponse:
    return await _handle_action("debug", payload, db, current_user)


@router.post("/fix", response_model=CodeAssistantResponse, dependencies=[Depends(enforce_rate_limit)])
async def fix_code(
    payload: CodeAssistantRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> CodeAssistantResponse:
    return await _handle_action("fix", payload, db, current_user)


@router.post("/optimize", response_model=CodeAssistantResponse, dependencies=[Depends(enforce_rate_limit)])
async def optimize_code(
    payload: CodeAssistantRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> CodeAssistantResponse:
    return await _handle_action("optimize", payload, db, current_user)


@router.post("/refactor", response_model=CodeAssistantResponse, dependencies=[Depends(enforce_rate_limit)])
async def refactor_code(
    payload: CodeAssistantRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> CodeAssistantResponse:
    return await _handle_action("refactor", payload, db, current_user)


@router.post("/test", response_model=CodeAssistantResponse, dependencies=[Depends(enforce_rate_limit)])
async def generate_tests(
    payload: CodeAssistantRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> CodeAssistantResponse:
    return await _handle_action("test", payload, db, current_user)


@router.post("/review", response_model=CodeAssistantResponse, dependencies=[Depends(enforce_rate_limit)])
async def review_code(
    payload: CodeAssistantRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> CodeAssistantResponse:
    return await _handle_action("review", payload, db, current_user)


@router.post("/convert", response_model=CodeAssistantResponse, dependencies=[Depends(enforce_rate_limit)])
async def convert_code(
    payload: CodeAssistantRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> CodeAssistantResponse:
    return await _handle_action("convert", payload, db, current_user)


@router.post("/explain-error", response_model=CodeAssistantResponse, dependencies=[Depends(enforce_rate_limit)])
async def explain_error(
    payload: CodeAssistantRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> CodeAssistantResponse:
    return await _handle_action("explain_error", payload, db, current_user)


@router.post("/problem-solve", response_model=ProblemSolveResponse, dependencies=[Depends(enforce_rate_limit)])
async def problem_solve(
    payload: ProblemSolveRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> ProblemSolveResponse:
    result, used_model, usage = await run_problem_solve(
        db=db,
        user=current_user,
        problem=payload.problem,
        language=payload.language,
        difficulty=payload.difficulty,
        model=payload.model,
    )
    return ProblemSolveResponse(
        model=used_model,
        language=payload.language,
        result=result,
        usage=usage,
    )
