# AtriloraGPT Deployment Guide

## Docker Compose (Recommended for Production)
1. Copy `.env.example` to `.env` in the project root and set:
   - `OPENROUTER_API_KEY`
   - `SECRET_KEY` (use a strong random string)
   - `ALLOWED_ORIGINS` (your production domain)
2. Build and start PostgreSQL, FastAPI backend, and Nginx frontend:
```bash
docker compose up -d --build
```
3. The backend automatically runs `alembic upgrade head` on startup to apply PostgreSQL migrations.
4. Access the application at `http://localhost:5173` (or configure a reverse proxy / TLS termination in front of port 80).

## Database Migrations (PostgreSQL)
To create or apply migrations manually:
```bash
cd backend
alembic revision --autogenerate -m "Description"
alembic upgrade head
```
