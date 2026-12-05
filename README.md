# Nova Studio

Studio sáng tác nhạc có AI cho rapper và ca sĩ: viết lời, flow, giai điệu, beat, giọng hát.
Tích hợp mọi LLM (local qua Ollama và API: Claude, GPT, Gemini, DeepSeek, Qwen…) và MCP.

Kế hoạch: [docs/GOAL_PLAN.md](docs/GOAL_PLAN.md)

## Cấu trúc

```
backend/   FastAPI: lõi module, lớp LLM, phân tích lời, MCP
frontend/  React + TypeScript + Vite: studio, hiệu ứng, sóng âm
worker/    Python: model âm thanh nặng (giai đoạn 4)
docs/      Goal plan, kiến trúc
```

## Chạy

Yêu cầu: Python 3.12 + [uv](https://docs.astral.sh/uv/), Node 22+ + pnpm.

```bash
cp .env.example .env
make dev-backend    # http://localhost:8000/health
make dev-frontend   # http://localhost:5173
make check          # lint, typecheck, test
```
