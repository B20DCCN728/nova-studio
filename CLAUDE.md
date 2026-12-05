# CLAUDE.md — Nova Studio

- Studio sáng tác nhạc có AI cho rapper và ca sĩ. Goal plan ở `docs/GOAL_PLAN.md`, làm theo thứ tự giai đoạn.
- Trả lời người dùng bằng tiếng Việt.
- Stack: backend Python 3.12 + FastAPI (+ `engine/` librosa, pretty_midi, FFmpeg), SQLite; frontend React 19 + TypeScript + Vite + CSS thuần (dashboard gộp từ Music AI Studio); worker GPU Python.
- Cổng dev: backend 8010, frontend 127.0.0.1:5180 (các cổng 8000/5173–5175 đang dùng cho dự án khác trên máy).
- Kiến trúc ports & adapters: module chỉ phụ thuộc port (interface), không phụ thuộc adapter cụ thể.
- Mỗi việc trong goal plan là một nhánh + commit nhỏ có test; đánh dấu ✅ trong `docs/GOAL_PLAN.md` khi xong.
- Không commit bí mật (API key); dùng keychain hoặc `.env` (đã ignore) và `.env.example`.
- Kiểm tra license trước khi thêm thư viện: không dùng AGPL/phi thương mại trong lõi.
- Ngoài phạm vi: nhái giọng hoặc dùng tên nghệ sĩ thật để sinh nhạc; nhân bản giọng không có đồng ý; huấn luyện trên nhạc không có giấy phép.
