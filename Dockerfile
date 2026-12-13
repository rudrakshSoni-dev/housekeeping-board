# One service: FastAPI serves /api and the built frontend. One URL, no CORS.

FROM node:22-slim AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim
COPY --from=ghcr.io/astral-sh/uv:0.13 /uv /usr/local/bin/uv
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
WORKDIR /app/backend
COPY backend/pyproject.toml backend/uv.lock backend/.python-version ./
RUN uv sync --frozen --no-dev --no-install-project
COPY backend/app ./app
COPY --from=web /web/dist /app/frontend/dist

ENV PATH="/app/backend/.venv/bin:$PATH" STATIC_DIR=/app/frontend/dist PYTHONUNBUFFERED=1
RUN useradd --create-home app && chown app /app/backend
USER app
EXPOSE 8000
# Hosts set $PORT. --proxy-headers so rate limits see the guest's address, not the proxy's.
CMD uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips="*"
