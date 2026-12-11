# AtriloraGPT 2.0 — Provider & Infrastructure Integrations

AtriloraGPT 2.0 uses a provider-independent adapter architecture. Every capability reads credentials from environment variables on the backend (never exposed to the frontend) and returns a clear `503 Service Unavailable` with setup instructions if its provider is not configured.

## 1. Language Models & Coding (OpenRouter)
- **Adapter**: `backend/app/services/openrouter_service.py`
- **Env vars**:
  - `OPENROUTER_API_KEY`: Your OpenRouter API key
  - `OPENROUTER_BASE_URL`: `https://openrouter.ai/api/v1`
  - `DEFAULT_MODEL`: `openrouter/free`
- **Behavior**: Dynamic model discovery (`/api/models`), SSE streaming, automatic fallback chain across free models, and strict free-only guardrail.

## 2. Google Authentication (Google OAuth 2.0)
- **Adapter**: `backend/app/services/auth_service.py` (`authenticate_google_user`)
- **Env vars**:
  - `GOOGLE_CLIENT_ID`: OAuth 2.0 Web Client ID from Google Cloud Console
  - `GOOGLE_CLIENT_SECRET`: OAuth 2.0 Client Secret
  - `GOOGLE_REDIRECT_URI`: `http://localhost:5173/auth/google/callback`
- **Behavior**: Verifies Google ID tokens via `https://oauth2.googleapis.com/tokeninfo`, links or creates user accounts, marks email as verified, and issues an AtriloraGPT session JWT.

## 3. Image Studio (OpenAI-Compatible Images API)
- **Adapter**: `backend/app/services/image_service.py`
- **Env vars**:
  - `IMAGE_PROVIDER_API_KEY` (or `OPENAI_API_KEY`)
  - `IMAGE_PROVIDER_BASE_URL`: Defaults to `https://api.openai.com/v1`
  - `IMAGE_DEFAULT_MODEL`: Defaults to `gpt-image-1`
- **Behavior**: Supports text-to-image generation and natural-language image editing (`images.generate` and `images.edit`), persisting outputs in user-scoped storage.

## 4. Video Studio (FFmpeg + External AI Video Provider)
- **Adapter**: `backend/app/services/video_service.py`
- **Local tool**: `ffmpeg` binary in `PATH` for deterministic trim, compress, and audio extraction via `BackgroundJob`.
- **External AI Video Env vars**:
  - `VIDEO_PROVIDER_BASE_URL`
  - `VIDEO_PROVIDER_API_KEY`
  - `VIDEO_DEFAULT_MODEL`

## 5. Audio Studio (Whisper STT, TTS & FFmpeg)
- **Adapter**: `backend/app/services/audio_service.py`
- **Env vars**:
  - `AUDIO_PROVIDER_API_KEY` (or `OPENAI_API_KEY`)
  - `AUDIO_PROVIDER_BASE_URL`: Defaults to `https://api.openai.com/v1`
  - `STT_DEFAULT_MODEL`: Defaults to `whisper-1`
  - `TTS_DEFAULT_MODEL`: Defaults to `gpt-4o-mini-tts`
- **Local tool**: `ffmpeg` for format conversion (`mp3`, `wav`, `ogg`, `m4a`).

## 6. Document & File Intelligence
- **Adapter**: `backend/app/services/document_service.py`
- **Supported formats**: `.pdf`, `.docx`, `.txt`, `.md`, `.csv`, `.xlsx`, `.zip`, and source code files.
- **Optional Python libraries** for rich parsing: `pymupdf` (PDF), `python-docx` (DOCX), `pandas` + `openpyxl` (XLSX). Built-in parsers handle TXT, MD, CSV, code, and ZIP archives out of the box.

## 7. Email Verification & Password Reset (SMTP)
- **Env vars**: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL`, `FRONTEND_URL`.
- **Behavior**: Sends verification and reset links via TLS SMTP when configured; logs links on the server in local development when `SMTP_HOST` is empty.
