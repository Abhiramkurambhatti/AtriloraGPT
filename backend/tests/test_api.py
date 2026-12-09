from __future__ import annotations

import os
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

os.environ.setdefault("DATABASE_URL", "sqlite:///./test_atrilora.db")

from app.db.base import Base
from app.db.session import engine
from app.main import app


@pytest.fixture(autouse=True)
def setup_test_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)


client = TestClient(app)


def test_health_check():
    resp = client.get("/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["service"] == "AtriloraGPT"
    assert data["default_model"] == "openrouter/free"


def test_auth_register_and_login():
    reg = client.post(
        "/api/auth/register",
        json={
            "email": "alice@atrilora.dev",
            "name": "Alice",
            "password": "securepassword123",
        },
    )
    assert reg.status_code == 200
    token = reg.json()["access_token"]
    assert token

    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == "alice@atrilora.dev"

    login = client.post(
        "/api/auth/login",
        json={"email": "alice@atrilora.dev", "password": "securepassword123"},
    )
    assert login.status_code == 200
    assert login.json()["user"]["name"] == "Alice"


def test_conversations_crud_pin_search_export():
    created = client.post(
        "/api/conversations",
        json={"title": "FastAPI Architecture", "model": "openrouter/free", "mode": "chat"},
    )
    assert created.status_code == 201
    conv_id = created.json()["id"]

    # Pin
    pin = client.post(f"/api/conversations/{conv_id}/pin")
    assert pin.status_code == 200
    assert pin.json()["is_pinned"] is True

    # Rename
    upd = client.patch(
        f"/api/conversations/{conv_id}",
        json={"title": "FastAPI Clean Architecture"},
    )
    assert upd.status_code == 200
    assert upd.json()["title"] == "FastAPI Clean Architecture"

    # Search
    search = client.get("/api/conversations?q=Clean")
    assert search.status_code == 200
    assert len(search.json()) == 1

    # Export Markdown
    export = client.get(f"/api/conversations/{conv_id}/export")
    assert export.status_code == 200
    assert "FastAPI Clean Architecture" in export.text

    # Delete
    deleted = client.delete(f"/api/conversations/{conv_id}")
    assert deleted.status_code == 204


def test_chat_and_context_persistence():
    mock_reply = ("Here is a Python binary search implementation.", "openrouter/free", {"prompt_tokens": 20, "completion_tokens": 30, "total_tokens": 50})
    with patch("app.services.openrouter_service.openrouter_service.chat_completion", new=AsyncMock(return_value=mock_reply)):
        resp = client.post(
            "/api/chat",
            json={"message": "Write binary search in Python", "model": "openrouter/free"},
        )
        assert resp.status_code == 200
        data = resp.json()
        conv_id = data["conversation_id"]
        assert data["assistant_message"]["content"] == mock_reply[0]

        # Follow-up question in same conversation
        resp2 = client.post(
            "/api/chat",
            json={"conversation_id": conv_id, "message": "What is its time complexity?"},
        )
        assert resp2.status_code == 200

        detail = client.get(f"/api/conversations/{conv_id}")
        assert detail.status_code == 200
        assert len(detail.json()["messages"]) == 4


def test_code_assistant_and_problem_solve():
    mock_reply = ("```python\ndef add(a, b):\n    return a + b\n```", "openrouter/free", {"prompt_tokens": 10, "completion_tokens": 15, "total_tokens": 25})
    with patch("app.services.openrouter_service.openrouter_service.chat_completion", new=AsyncMock(return_value=mock_reply)):
        for endpoint in ("/api/code/generate", "/api/code/explain", "/api/code/debug", "/api/code/optimize", "/api/code/review", "/api/code/test"):
            r = client.post(endpoint, json={"code": "def f(x): return x", "language": "python"})
            assert r.status_code == 200
            assert r.json()["model"] == "openrouter/free"

        ps = client.post(
            "/api/code/problem-solve",
            json={"problem": "Two Sum", "language": "python", "difficulty": "Easy"},
        )
        assert ps.status_code == 200
        assert ps.json()["language"] == "python"


def test_file_upload_security_rejects_disallowed_extension():
    resp = client.post(
        "/api/files/upload",
        files={"file": ("malware.exe", b"MZ...", "application/octet-stream")},
    )
    assert resp.status_code == 400

    ok_resp = client.post(
        "/api/files/upload",
        files={"file": ("app.py", b"print('hello')\n", "text/x-python")},
    )
    assert ok_resp.status_code == 200
    assert ok_resp.json()["filename"] == "app.py"
    assert "print('hello')" in ok_resp.json()["extracted_text"]


def test_models_endpoint():
    resp = client.get("/api/models")
    assert resp.status_code == 200
    models = resp.json()
    assert len(models) >= 6
    ids = {m["id"] for m in models}
    for expected in (
        "openrouter/free",
        "nvidia/nemotron-3-ultra-550b-a55b:free",
        "recursive/flint-v1.1:free",
        "google/gemma-4-26b-a4b-it:free",
        "particle-ai/particle-1:free",
        "meta/muse-ember-1.1:free",
    ):
        assert expected in ids


def test_auto_model_routing_and_free_only_guardrail():
    from app.core.models_config import select_auto_model
    from app.services.openrouter_service import openrouter_service

    assert select_auto_model("reasoning", "Prove P != NP") == "nvidia/nemotron-3-ultra-550b-a55b:free"
    assert select_auto_model("coding", "Write a binary search function") == "recursive/flint-v1.1:free"
    assert select_auto_model("coding", "Design a multi-file microservice architecture") == "particle-ai/particle-1:free"
    assert select_auto_model("chat", "Hello") == "google/gemma-4-26b-a4b-it:free"
    assert select_auto_model("auto", "Hi") == "meta/muse-ember-1.1:free"
    assert openrouter_service.is_free_model("openai/gpt-4o") is False
    assert openrouter_service.is_free_model("openrouter/free") is True
