from __future__ import annotations

import os
from unittest.mock import AsyncMock, MagicMock, patch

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


def register_and_get_headers(
    email: str = "dev@atrilora.dev",
    name: str = "Dev User",
    password: str = "securepassword123",
) -> dict[str, str]:
    reg = client.post(
        "/api/auth/register",
        json={"email": email, "name": name, "password": password},
    )
    assert reg.status_code == 200
    token = reg.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_health_check():
    resp = client.get("/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["service"] == "AtriloraGPT"
    assert data["default_model"] == "openrouter/free"


def test_protected_endpoints_require_auth():
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/conversations").status_code == 401
    assert client.get("/api/dashboard").status_code == 401


def test_auth_register_login_and_sessions():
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
    assert reg.json()["user"]["email_verified"] is False

    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == "alice@atrilora.dev"

    login = client.post(
        "/api/auth/login",
        json={
            "email": "alice@atrilora.dev",
            "password": "securepassword123",
            "remember_me": True,
        },
    )
    assert login.status_code == 200
    login_token = login.json()["access_token"]
    assert login.json()["user"]["name"] == "Alice"

    # List sessions
    sessions_resp = client.get(
        "/api/auth/sessions", headers={"Authorization": f"Bearer {login_token}"}
    )
    assert sessions_resp.status_code == 200
    sessions = sessions_resp.json()
    assert len(sessions) == 2
    assert any(s["is_current"] and s["remember_me"] for s in sessions)

    # Logout revokes current session
    logout_resp = client.post(
        "/api/auth/logout", headers={"Authorization": f"Bearer {login_token}"}
    )
    assert logout_resp.status_code == 200
    assert (
        client.get("/api/auth/me", headers={"Authorization": f"Bearer {login_token}"}).status_code
        == 401
    )


def test_multi_user_isolation():
    alice_headers = register_and_get_headers("alice@atrilora.dev", "Alice")
    bob_headers = register_and_get_headers("bob@atrilora.dev", "Bob")

    created = client.post(
        "/api/conversations",
        headers=alice_headers,
        json={"title": "Alice Secret Plan", "model": "openrouter/free", "mode": "chat"},
    )
    assert created.status_code == 201
    conv_id = created.json()["id"]

    # Bob cannot see or access Alice's conversation
    bob_list = client.get("/api/conversations", headers=bob_headers)
    assert bob_list.status_code == 200
    assert len(bob_list.json()) == 0

    assert client.get(f"/api/conversations/{conv_id}", headers=bob_headers).status_code == 404
    assert (
        client.patch(
            f"/api/conversations/{conv_id}",
            headers=bob_headers,
            json={"title": "Hacked"},
        ).status_code
        == 404
    )
    assert client.delete(f"/api/conversations/{conv_id}", headers=bob_headers).status_code == 404


def test_email_verification_and_password_reset():
    from app.db.session import SessionLocal
    from app.services.auth_service import request_password_reset, resend_verification_email
    from app.models import User

    headers = register_and_get_headers("verify@atrilora.dev", "Verify User", "oldpassword123")
    with SessionLocal() as db:
        user = db.query(User).filter(User.email == "verify@atrilora.dev").first()
        assert user is not None
        raw_verify = resend_verification_email(db, user)
        assert raw_verify

    v_resp = client.post("/api/auth/verify-email", json={"token": raw_verify})
    assert v_resp.status_code == 200
    assert v_resp.json()["email_verified"] is True

    with SessionLocal() as db:
        raw_reset = request_password_reset(db, "verify@atrilora.dev")
        assert raw_reset

    r_resp = client.post(
        "/api/auth/reset-password",
        json={"token": raw_reset, "new_password": "newsecurepassword456"},
    )
    assert r_resp.status_code == 200

    # Old session should be revoked after password reset
    assert client.get("/api/auth/me", headers=headers).status_code == 401

    # New password works
    new_login = client.post(
        "/api/auth/login",
        json={"email": "verify@atrilora.dev", "password": "newsecurepassword456"},
    )
    assert new_login.status_code == 200


def test_google_auth_config_and_login():
    # Unconfigured returns 503
    unconf = client.post("/api/auth/google", json={"id_token": "fake-google-token-12345"})
    assert unconf.status_code == 503

    mock_resp = MagicMock()
    mock_resp.status_code = 200
    mock_resp.json.return_value = {
        "aud": "test-client-id.apps.googleusercontent.com",
        "sub": "google-sub-999",
        "email": "guser@atrilora.dev",
        "email_verified": "true",
        "name": "Google User",
        "picture": "https://example.com/avatar.png",
    }

    from app.core.config import get_settings

    with patch.object(get_settings(), "GOOGLE_CLIENT_ID", "test-client-id.apps.googleusercontent.com"):
        with patch("httpx.AsyncClient.get", new=AsyncMock(return_value=mock_resp)):
            resp = client.post("/api/auth/google", json={"id_token": "valid-google-token-12345"})
            assert resp.status_code == 200
            data = resp.json()
            assert data["user"]["email"] == "guser@atrilora.dev"
            assert data["user"]["email_verified"] is True
            assert data["user"]["auth_provider"] == "google"


def test_profile_update_and_dashboard():
    headers = register_and_get_headers("dash@atrilora.dev", "Dash User")

    upd = client.patch(
        "/api/auth/profile",
        headers=headers,
        json={
            "full_name": "Dash Full Name",
            "bio": "AI Engineer",
            "preferred_language": "en",
            "response_style": "technical",
        },
    )
    assert upd.status_code == 200
    assert upd.json()["profile"]["full_name"] == "Dash Full Name"
    assert upd.json()["profile"]["response_style"] == "technical"

    dash = client.get("/api/dashboard", headers=headers)
    assert dash.status_code == 200
    body = dash.json()
    assert body["user"]["email"] == "dash@atrilora.dev"
    assert body["stats"]["total_conversations"] == 0


def test_conversations_crud_pin_search_export():
    headers = register_and_get_headers()
    created = client.post(
        "/api/conversations",
        headers=headers,
        json={"title": "FastAPI Architecture", "model": "openrouter/free", "mode": "chat"},
    )
    assert created.status_code == 201
    conv_id = created.json()["id"]

    # Pin
    pin = client.post(f"/api/conversations/{conv_id}/pin", headers=headers)
    assert pin.status_code == 200
    assert pin.json()["is_pinned"] is True

    # Rename
    upd = client.patch(
        f"/api/conversations/{conv_id}",
        headers=headers,
        json={"title": "FastAPI Clean Architecture"},
    )
    assert upd.status_code == 200
    assert upd.json()["title"] == "FastAPI Clean Architecture"

    # Search
    search = client.get("/api/conversations?q=Clean", headers=headers)
    assert search.status_code == 200
    assert len(search.json()) == 1

    # Export Markdown
    export = client.get(f"/api/conversations/{conv_id}/export", headers=headers)
    assert export.status_code == 200
    assert "FastAPI Clean Architecture" in export.text

    # Delete
    deleted = client.delete(f"/api/conversations/{conv_id}", headers=headers)
    assert deleted.status_code == 204


def test_chat_and_context_persistence():
    headers = register_and_get_headers()
    mock_reply = (
        "Here is a Python binary search implementation.",
        "openrouter/free",
        {"prompt_tokens": 20, "completion_tokens": 30, "total_tokens": 50},
    )
    with patch(
        "app.services.openrouter_service.openrouter_service.chat_completion",
        new=AsyncMock(return_value=mock_reply),
    ):
        resp = client.post(
            "/api/chat",
            headers=headers,
            json={"message": "Write binary search in Python", "model": "openrouter/free"},
        )
        assert resp.status_code == 200
        data = resp.json()
        conv_id = data["conversation_id"]
        assert data["assistant_message"]["content"] == mock_reply[0]

        # Follow-up question in same conversation
        resp2 = client.post(
            "/api/chat",
            headers=headers,
            json={"conversation_id": conv_id, "message": "What is its time complexity?"},
        )
        assert resp2.status_code == 200

        detail = client.get(f"/api/conversations/{conv_id}", headers=headers)
        assert detail.status_code == 200
        assert len(detail.json()["messages"]) == 4


def test_code_assistant_and_problem_solve():
    headers = register_and_get_headers()
    mock_reply = (
        "```python\ndef add(a, b):\n    return a + b\n```",
        "openrouter/free",
        {"prompt_tokens": 10, "completion_tokens": 15, "total_tokens": 25},
    )
    with patch(
        "app.services.openrouter_service.openrouter_service.chat_completion",
        new=AsyncMock(return_value=mock_reply),
    ):
        for endpoint in (
            "/api/code/generate",
            "/api/code/explain",
            "/api/code/debug",
            "/api/code/optimize",
            "/api/code/review",
            "/api/code/test",
        ):
            r = client.post(
                endpoint,
                headers=headers,
                json={"code": "def f(x): return x", "language": "python"},
            )
            assert r.status_code == 200
            assert r.json()["model"] == "openrouter/free"

        ps = client.post(
            "/api/code/problem-solve",
            headers=headers,
            json={"problem": "Two Sum", "language": "python", "difficulty": "Easy"},
        )
        assert ps.status_code == 200
        assert ps.json()["language"] == "python"


def test_file_upload_security_rejects_disallowed_extension():
    headers = register_and_get_headers()
    resp = client.post(
        "/api/files/upload",
        headers=headers,
        files={"file": ("malware.exe", b"MZ...", "application/octet-stream")},
    )
    assert resp.status_code == 400

    ok_resp = client.post(
        "/api/files/upload",
        headers=headers,
        files={"file": ("app.py", b"print('hello')\n", "text/x-python")},
    )
    assert ok_resp.status_code == 200
    assert ok_resp.json()["filename"] == "app.py"
    assert "print('hello')" in ok_resp.json()["extracted_text"]

    img_resp = client.post(
        "/api/files/upload",
        headers=headers,
        files={"file": ("photo.png", b"\x89PNG\r\n\x1a\nfake", "image/png")},
    )
    assert img_resp.status_code == 200
    assert "[Attached image: photo.png" in img_resp.json()["extracted_text"]

    vid_resp = client.post(
        "/api/files/upload",
        headers=headers,
        files={"file": ("clip.mp4", b"\x00\x00\x00\x18ftypmp42", "video/mp4")},
    )
    assert vid_resp.status_code == 200
    assert "[Attached video: clip.mp4" in vid_resp.json()["extracted_text"]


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


def test_multimodal_upload_isolation_and_document_qa():
    alice = register_and_get_headers("alice_media@atrilora.dev", "Alice Media")
    bob = register_and_get_headers("bob_media@atrilora.dev", "Bob Media")

    up = client.post(
        "/api/media/upload",
        headers=alice,
        files={"file": ("notes.md", b"# Atrilora Architecture\nFastAPI + PostgreSQL + OpenRouter.\n", "text/markdown")},
    )
    assert up.status_code == 200
    file_id = up.json()["id"]
    assert up.json()["media_type"] == "document"

    # Bob cannot see or download Alice's file
    assert client.get("/api/media/files", headers=bob).json() == []
    assert client.get(f"/api/media/files/{file_id}/download", headers=bob).status_code == 404
    assert client.delete(f"/api/media/files/{file_id}", headers=bob).status_code == 404

    # Document Q&A
    mock_reply = (
        "According to notes.md, the stack uses FastAPI, PostgreSQL, and OpenRouter.",
        "openrouter/free",
        {"prompt_tokens": 30, "completion_tokens": 15, "total_tokens": 45},
    )
    with patch(
        "app.services.openrouter_service.openrouter_service.chat_completion",
        new=AsyncMock(return_value=mock_reply),
    ):
        ask = client.post(
            "/api/studio/documents/ask",
            headers=alice,
            json={"question": "What stack does Atrilora use?", "document_ids": [file_id]},
        )
        assert ask.status_code == 200
        assert "FastAPI" in ask.json()["answer"]
        assert "notes.md" in ask.json()["sources"]


def test_studio_capabilities_and_provider_guards():
    headers = register_and_get_headers("studio@atrilora.dev", "Studio User")
    caps = client.get("/api/studio/capabilities", headers=headers)
    assert caps.status_code == 200
    assert caps.json()["document_intelligence"] is True

    # Unconfigured image/video/audio providers return 503 cleanly
    img_err = client.post(
        "/api/studio/image/generate",
        headers=headers,
        json={"prompt": "Minimalist black and ivory logo"},
    )
    assert img_err.status_code == 503

    vid_err = client.post(
        "/api/studio/video/generate",
        headers=headers,
        json={"prompt": "Product showcase video"},
    )
    assert vid_err.status_code == 503

    tts_err = client.post(
        "/api/studio/audio/tts",
        headers=headers,
        json={"text": "Welcome to AtriloraGPT 2.0"},
    )
    assert tts_err.status_code == 503

