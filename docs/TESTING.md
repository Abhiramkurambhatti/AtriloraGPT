# AtriloraGPT Testing Guide

## 1. Backend Automated Tests
Run the pytest suite from `backend/`:
```bash
cd backend
.venv/bin/python3 -m pytest -v
```
Tests cover:
- Health check & default model configuration (`openrouter/free`)
- User registration, login, and JWT authentication
- Conversation CRUD, pinning, search, and Markdown export
- Multi-turn chat context retention
- All AI Coding Assistant endpoints and Problem-Solving Mode
- File upload security (rejecting disallowed extensions like `.exe`)
- OpenRouter model discovery endpoint

## 2. Frontend Type Check & Production Build
```bash
cd frontend
npm run build
```

## 3. Live End-to-End Verification
1. Start backend (`uvicorn app.main:app --port 8000`) and frontend (`npm run dev`).
2. Verify `GET /api/models` returns `openrouter/free` and live OpenRouter models.
3. Send a chat message and verify SSE streaming, Markdown/code rendering, and follow-up context retention.
4. Open Developer Workspace, test Monaco Editor formatting/download, and run Code Assistant actions.
5. Switch to DSA Mode and solve a sample problem.
