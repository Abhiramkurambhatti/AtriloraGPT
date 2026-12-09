# AtriloraGPT

**AtriloraGPT** is a personal AI software engineering and problem-solving platform developed under **Atrilora Technologies**. It combines a ChatGPT-style conversational interface with a dedicated Monaco-powered Developer Workspace and a structured DSA / Problem-Solving Mode, powered by OpenRouter (`openrouter/free` by default).

## Key Features

- **OpenRouter Integration**: Uses `https://openrouter.ai/api/v1` via the OpenAI Python SDK with `openrouter/free` as the default model, dynamic model discovery, SSE streaming, and automatic fallback/error handling.
- **Conversational AI**: Streaming responses, Markdown + LaTeX (KaTeX) + syntax-highlighted code blocks, copy code/response, regenerate, edit & resend, stop generation, file attachments, search, pin/unpin, rename, and Markdown export.
- **Developer Workspace**: Embedded Monaco Editor (VS Code engine) supporting Python, TypeScript, JavaScript, Java, C, C++, Go, Rust, HTML, CSS, SQL, and JSON, paired with 10 AI Coding Assistant actions (Generate, Explain, Debug, Fix, Optimize, Refactor, Generate Tests, Code Review, Convert, Explain Errors).
- **Problem-Solving Mode**: Structured DSA & interview breakdown (problem understanding, requirements, brute-force, optimal solution, time/space complexity, edge cases, step-by-step explanation, and final code).
- **Security**: Backend-only API key storage, JWT authentication, PBKDF2 password hashing, sliding-window rate limiting, strict file upload extension/size validation, secret-redacting logs, and zero execution of user-submitted code.

## Quick Start (Local Development)

### 1. Backend
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp ../.env.example .env  # Add your OPENROUTER_API_KEY
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser. Interactive API docs are at `http://localhost:8000/docs`.

## Documentation
- [API Reference](docs/API.md)
- [Testing Guide](docs/TESTING.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
