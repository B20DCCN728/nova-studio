.PHONY: dev-backend dev-frontend check

dev-backend:
	cd backend && uv run uvicorn app.main:app --reload --port 8000

dev-frontend:
	cd frontend && pnpm dev

check:
	cd backend && uv run ruff check . && uv run ruff format --check . && uv run mypy && uv run pytest
	cd frontend && pnpm lint && pnpm typecheck && pnpm test && pnpm build
