# Nova Studio

Studio sáng tác nhạc có AI cho rapper và ca sĩ: viết lời, flow, giai điệu, beat, giọng hát.
Tích hợp mọi LLM (local qua Ollama và API: Claude, GPT, Gemini, DeepSeek, Qwen…) và MCP.

Kế hoạch: [docs/GOAL_PLAN.md](docs/GOAL_PLAN.md)

## Cấu trúc

```
backend/   FastAPI: lõi module, lớp LLM đa nhà cung cấp, module studio (/api/v1)
  engine/  phân tích audio, hợp âm/MIDI, pitch giọng, lời tiếng Việt, Opus/AAC/HLS
frontend/  React 19 + TypeScript + Vite: dashboard, Beat Studio, Models & khoá, player
worker/    Python: model âm thanh nặng (giai đoạn 4)
docs/      Goal plan, kiến trúc
```

## Chạy

Yêu cầu: Python 3.12 + [uv](https://docs.astral.sh/uv/), Node 22+ + pnpm, FFmpeg trong PATH
(chuyển mã Opus/AAC/HLS). Tuỳ chọn: [Ollama](https://ollama.com) để chạy model local miễn phí.

```bash
cp .env.example .env
make dev-backend    # http://127.0.0.1:8010/health
make dev-frontend   # http://127.0.0.1:5180  (proxy /api → backend)
make check          # lint, typecheck, test
```

Khoá API nhập ở trang **Models & khoá** (lưu vào keychain hệ điều hành). Dữ liệu studio
(SQLite, upload, media) nằm ở `backend/storage/` (đã ignore).

Nguồn gốc: dashboard và engine nhạc đến từ dự án Music AI Studio, đã gộp vào đây.
