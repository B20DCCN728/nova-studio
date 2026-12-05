<div align="center">

<img src="docs/assets/banner.svg" alt="Nova Studio — AI music studio for rappers & singers" width="100%">

<br>

**Studio sáng tác nhạc có AI cho rapper và ca sĩ — chạy trên máy bạn, nói chuyện với mọi LLM.**

*Beat · flow · lời · hoà âm · cao độ giọng — một nơi, một vibe.*

<br>

[![CI](https://github.com/B20DCCN728/nova-studio/actions/workflows/ci.yml/badge.svg)](https://github.com/B20DCCN728/nova-studio/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-ff3ea5?style=flat-square)](LICENSE)
![Python](https://img.shields.io/badge/python-3.12-3776ab?style=flat-square&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-19-61dafb?style=flat-square&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178c6?style=flat-square&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646cff?style=flat-square&logo=vite&logoColor=white)
![Ollama](https://img.shields.io/badge/local%20LLM-Ollama-000000?style=flat-square&logo=ollama&logoColor=white)
![Local-first](https://img.shields.io/badge/local--first-yes-b84dff?style=flat-square)

[Tính năng](#-tính-năng) · [Ảnh](#-ảnh-chụp) · [Chạy ngay](#-chạy-ngay) · [Kiến trúc](#-kiến-trúc) · [Lộ trình](#-lộ-trình) · [Đóng góp](#-đóng-góp)

</div>

---

> **TL;DR (English)** — Nova Studio is a local-first AI music workstation for rappers and singers.
> A 16-step Web Audio beat machine with a glowing visualizer, a Vietnamese-aware lyric pad
> (syllables per bar, rhyme tails, tones), chord progressions → MIDI, vocal pitch tracking,
> audio analysis with Opus/AAC/HLS streaming, and an assistant that routes between **Claude, GPT,
> Gemini, DeepSeek, Qwen, OpenRouter or a local Ollama model** — with automatic fallback and a live
> token/cost meter. FastAPI + React 19. MIT licensed.

## ✨ Tính năng

| | |
|---|---|
| 🥁 **Beat Studio** | Máy beat 16 bước (kick · snare · hi-hat · 808) tổng hợp bằng Web Audio, lookahead scheduling chuẩn nhịp, swing. Preset cho **6 dòng nhạc**: Hip-hop/Trap, Pop, K-pop, Phonk, Drill, V-pop. |
| 🌌 **Visualizer phát sáng** | Vòng phổ neon + dạng sóng vẽ bằng Canvas từ `AnalyserNode` — phản ứng theo âm thanh thật, tự tắt chuyển động khi bật `prefers-reduced-motion`. |
| ✍️ **Viết lời theo ô nhịp** | Mỗi dòng = một ô nhịp; đếm âm tiết tiếng Việt, tô màu độ vừa flow theo dòng nhạc, ước lượng thời lượng bài. |
| 🔤 **Phân tích lời tiếng Việt** | Đoạn `[Verse]`/`[Hook]`, đuôi vần, mật độ vần, thanh điệu bằng/trắc cho từng dòng. |
| 🎹 **Harmony & MIDI** | Vòng hợp âm theo bậc (triad/7th/extended) ở mọi giọng và điệu thức, motif giai điệu có seed, xuất **MIDI** mở được trong mọi DAW. |
| 🎤 **Vocal pitch** | Dò cao độ giọng hát từ bản thu, hiển thị nốt theo thời gian để căn chỉnh hook. |
| 🎧 **Thư viện & player** | Upload demo → phân tích BPM/key/độ lớn → chuyển mã **Opus/AAC**, đóng gói **HLS** đa bitrate; player toàn màn hình, karaoke, 4 theme. |
| 🤖 **Mọi LLM, một giao diện** | Claude, GPT, Gemini, DeepSeek, Qwen, OpenRouter **và model local qua Ollama**. Router chọn model theo tác vụ (vần · câu · cả bài · phân tích · chat), tự **fallback** khi lỗi, stream SSE, đếm **token + chi phí** realtime. |
| 🧑‍🎤 **Agent sáng tác** | Songwriter, producer, … đọc ngữ cảnh dự án (BPM, key, lời) rồi trả lời qua router LLM. |
| 🔐 **Khoá an toàn** | API key nằm trong **keychain hệ điều hành**, không ghi log, không bao giờ trả ngược về trình duyệt. |

## 📸 Ảnh chụp

<table>
  <tr>
    <td colspan="2"><img src="docs/assets/screenshots/beat-studio.webp" alt="Beat Studio: máy beat 16 bước, visualizer, lời theo ô nhịp"></td>
  </tr>
  <tr>
    <td><img src="docs/assets/screenshots/home.webp" alt="Trang chủ với dự án mẫu"></td>
    <td><img src="docs/assets/screenshots/lyrics.webp" alt="Phân tích lời: âm tiết, vần, thanh điệu"></td>
  </tr>
  <tr>
    <td><img src="docs/assets/screenshots/harmony.webp" alt="Harmony & MIDI: vòng hợp âm F# minor"></td>
    <td><img src="docs/assets/screenshots/models.webp" alt="Models & khoá API"></td>
  </tr>
</table>

## 🚀 Chạy ngay

**Cần có:** Python 3.12 + [uv](https://docs.astral.sh/uv/) · Node 22+ + [pnpm](https://pnpm.io) · [FFmpeg](https://ffmpeg.org) trong `PATH`.
**Tuỳ chọn:** [Ollama](https://ollama.com) để chạy AI miễn phí trên máy (`ollama pull qwen3:1.7b`).

```bash
git clone https://github.com/B20DCCN728/nova-studio.git
cd nova-studio
cp .env.example .env

make dev-backend     # API  → http://127.0.0.1:8010/health
make dev-frontend    # App  → http://127.0.0.1:5180
```

Mở **http://127.0.0.1:5180**, vào **Models & keys** để dán khoá API (hoặc chỉ dùng Ollama), rồi qua **Beat Studio** bấm ▶.

<details>
<summary>Không có <code>make</code>? (Windows)</summary>

```bash
cd backend  && uv sync && uv run uvicorn app.main:app --reload --port 8010
cd frontend && pnpm install && pnpm dev
```
</details>

<details>
<summary>Kiểm tra toàn bộ (giống CI)</summary>

```bash
make check   # ruff · ruff format · mypy --strict · pytest · tsc · vitest · vite build
```
</details>

## 🧠 Model được hỗ trợ

Khai báo trong [`backend/config/models.yaml`](backend/config/models.yaml) — thêm model mới không cần sửa code.

| Nhà cung cấp | Model mẫu | Ghi chú |
|---|---|---|
| Anthropic | Claude Opus / Sonnet / Haiku 5.5 | SDK chính thức, structured output |
| OpenAI | GPT-5, GPT-5 mini | |
| Google | Gemini 2.5 Pro / Flash | qua endpoint tương thích OpenAI |
| DeepSeek | deepseek-chat, deepseek-reasoner | |
| Alibaba | Qwen Max / Plus | DashScope |
| OpenRouter | `openrouter/auto` | hàng trăm model qua một khoá |
| **Ollama (local)** | qwen3:4b, qwen3:1.7b | miễn phí, offline, chạy được trên GPU 4 GB |

## 🏗 Kiến trúc

Lõi **module + ports & adapters**: mỗi module chỉ phụ thuộc interface (port), adapter cụ thể được tiêm qua DI container; module giao tiếp qua event bus.

```mermaid
flowchart LR
  subgraph FE["Frontend · React 19 + Vite"]
    UI["Dashboard · Library · Player"]
    BS["Beat Studio<br/>Web Audio + Canvas"]
    MK["Models & keys"]
  end

  subgraph BE["Backend · FastAPI /api/v1"]
    K(("Kernel<br/>DI + EventBus"))
    LLM["LLM module<br/>Router · fallback · SSE"]
    ST["Studio module<br/>projects · tracks · lyrics · agents"]
    SEC["Secrets module<br/>OS keychain"]
    ENG["engine/<br/>librosa · MIDI · pitch · FFmpeg"]
  end

  CLOUD["Claude · GPT · Gemini<br/>DeepSeek · Qwen · OpenRouter"]
  OLL["Ollama (local)"]
  DB[("SQLite<br/>+ media")]

  UI & BS & MK -- "REST / SSE" --> K
  K --> LLM & ST & SEC
  ST --> ENG --> DB
  ST -- agents --> LLM
  LLM --> CLOUD & OLL
  LLM -. keys .-> SEC
```

```
nova-studio/
├── backend/
│   ├── app/
│   │   ├── core/        # Kernel, Container, EventBus
│   │   ├── ports/       # interface: LLMProvider, SecretStore, …
│   │   ├── adapters/    # Claude SDK, OpenAI-compatible, keychain, …
│   │   ├── llm/         # registry YAML + router chọn model
│   │   ├── modules/     # system · secrets · llm · studio
│   │   └── studio/      # API dự án, track, ảnh, nhạc, giọng, lời, agent
│   ├── engine/          # phân tích audio, hợp âm/MIDI, motif, pitch, lời, chuyển mã
│   ├── config/models.yaml
│   └── tests/           # pytest (120 test)
├── frontend/src/
│   ├── pages/           # Home, Library, Projects, Beats, Models, …
│   ├── features/beats/  # BeatEngine, presets, lưới beat, visualizer, LyricsPad
│   ├── features/llm/    # client SSE, ChatPanel
│   └── music-lab/       # tiện ích âm nhạc dùng chung
└── docs/                # GOAL_PLAN, dự án mẫu, ảnh
```

## 🗺 Lộ trình

Kế hoạch đầy đủ ở [`docs/GOAL_PLAN.md`](docs/GOAL_PLAN.md).

- [x] **Nền móng** — kernel module, CI, kho khoá an toàn
- [x] **Lớp LLM đa nhà cung cấp** — registry, router, fallback, stream, đo chi phí
- [x] **Studio** — Beat Studio, thư viện, phân tích audio, HLS, hợp âm/MIDI, pitch giọng
- [ ] **Lời nhạc** — lưới flow theo phách, kiểm tra thanh điệu ↔ giai điệu, trợ lý punchline, luyện freestyle
- [ ] **Âm nhạc ký hiệu** — LLM sinh hợp âm/giai điệu/beat → MIDI, piano roll
- [ ] **Âm thanh** — sinh bài có giọng, tách stem, phòng thu giọng realtime
- [ ] **UI trình diễn** — visualizer 3D, chủ đề theo dòng nhạc
- [ ] **MCP** — mở công cụ của Nova cho mọi AI client
- [ ] **Cộng tác & xuất bản**

## 🛡 AI có trách nhiệm

- Không nhái giọng hay dùng tên nghệ sĩ thật để sinh nhạc; không nhân bản giọng khi chưa có đồng ý.
- Không huấn luyện trên nhạc không có giấy phép.
- Dữ liệu mẫu (như [*Không còn ai ở lại*](docs/examples/khong-con-ai-o-lai)) là sáng tác gốc của repo, tự do dùng làm template.

## 🤝 Đóng góp

PR rất được chào đón — đọc [CONTRIBUTING.md](CONTRIBUTING.md) trước nhé. Lỗi bảo mật xin báo riêng theo [SECURITY.md](SECURITY.md).

## 📄 Giấy phép

[MIT](LICENSE) © 2026 B20DCCN728

<div align="center">
<sub>Làm bằng ☕, 808 và rất nhiều đêm muộn.</sub>
</div>
