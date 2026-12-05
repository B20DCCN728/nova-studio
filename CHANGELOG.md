# Changelog

Định dạng theo [Keep a Changelog](https://keepachangelog.com/vi/1.1.0/), phiên bản theo [SemVer](https://semver.org/lang/vi/).

## [0.3.0] — 2026-12-05

### Thêm
- Gộp Music AI Studio: dashboard (Library, Projects, Analyze, Harmony & MIDI, Vocal pitch, Lyrics, Agents, player HLS, 4 theme) và `engine/` (phân tích audio, hợp âm/MIDI, motif, pitch giọng, lời tiếng Việt, chuyển mã Opus/AAC/HLS).
- **Beat Studio**: máy beat 16 bước Web Audio, 6 preset dòng nhạc, visualizer phát sáng, viết lời theo ô nhịp, trợ lý AI có ngữ cảnh bài, lưu vào dự án.
- **Models & khoá API**: nhập khoá vào keychain, bảng model, chat thử.
- Agent sáng tác chạy qua router LLM đa nhà cung cấp.
- Mọi API dưới `/api/v1`.

### Sửa
- HLS trên Windows: playlist ghi đường dẫn `\` và file `init_N.mp4` rơi ra thư mục hiện hành.

## [0.2.0]

### Thêm
- Lớp LLM đa nhà cung cấp: Claude (SDK chính thức), OpenAI-compatible (GPT, Gemini, DeepSeek, Qwen, OpenRouter, Ollama), registry YAML, router theo tác vụ, fallback, stream SSE, đo chi phí.

## [0.1.0]

### Thêm
- Nền móng: kernel module (DI container, event bus), kho khoá an toàn, CI.
