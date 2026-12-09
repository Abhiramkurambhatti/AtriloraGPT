# AtriloraGPT API Documentation

Base URL: `http://localhost:8000` (Interactive OpenAPI docs available at `/docs` and `/redoc`).

## Authentication
- `POST /api/auth/register` — Register a new user account and receive a Bearer JWT.
- `POST /api/auth/login` — Authenticate and receive a Bearer JWT.
- `GET /api/auth/me` — Get the current authenticated user profile.

## Models
- `GET /api/models` — List available OpenRouter models (`openrouter/free` is default). Pass `?refresh=true` to bypass the 5-minute cache.

## Chat & Streaming
- `POST /api/chat` — Send a message and receive a full completion response.
- `POST /api/chat/stream` — Send a message and receive Server-Sent Events (`meta`, `delta`, `done`, `error`).
- `POST /api/chat/regenerate` — Regenerate the last assistant response in a conversation.
- `POST /api/chat/edit` — Edit a user message and regenerate from that point forward.

## Conversations
- `GET /api/conversations?q=...` — List conversations (with optional search query).
- `POST /api/conversations` — Create a new conversation.
- `GET /api/conversations/{id}` — Retrieve conversation details and full message history.
- `PATCH /api/conversations/{id}` — Rename or update conversation model/system prompt.
- `DELETE /api/conversations/{id}` — Delete a conversation.
- `POST /api/conversations/{id}/pin` — Toggle pinned status.
- `GET /api/conversations/{id}/export` — Download conversation as a `.md` Markdown file.

## AI Coding Assistant & Problem Solving
- `POST /api/code/generate` — Generate code from natural language instructions.
- `POST /api/code/explain` — Line-by-line code explanation.
- `POST /api/code/debug` — Identify bugs and root causes.
- `POST /api/code/fix` — Return corrected code and explanation.
- `POST /api/code/optimize` — Optimize performance and readability.
- `POST /api/code/refactor` — Improve modularity and maintainability.
- `POST /api/code/test` — Generate unit tests and edge cases.
- `POST /api/code/review` — Senior-engineer code & security review.
- `POST /api/code/convert` — Convert code between languages (`target_language`).
- `POST /api/code/explain-error` — Explain compiler/runtime errors and stack traces.
- `POST /api/code/problem-solve` — Structured DSA & interview problem-solving breakdown.

## Files, Settings & Usage
- `POST /api/files/upload` — Upload an allowed source/text file (max 5MB).
- `GET /api/settings` / `PUT /api/settings` — Read/update user preferences.
- `GET /api/usage` — Retrieve token and request usage summary.
