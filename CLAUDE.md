# CLAUDE.md — Nova Studio

- Studio sáng tác nhạc có AI cho rapper và ca sĩ. Goal plan ở `docs/GOAL_PLAN.md`, làm theo thứ tự giai đoạn.
- Trả lời người dùng bằng tiếng Việt.
- Stack: backend Python 3.12 + FastAPI; frontend React + TypeScript + Vite + Tailwind v4; worker GPU Python.
- Kiến trúc ports & adapters: module chỉ phụ thuộc port (interface), không phụ thuộc adapter cụ thể.
- Mỗi việc trong goal plan là một nhánh + commit nhỏ có test; đánh dấu ✅ trong `docs/GOAL_PLAN.md` khi xong.
- Không commit bí mật (API key); dùng keychain hoặc `.env` (đã ignore) và `.env.example`.
- Kiểm tra license trước khi thêm thư viện: không dùng AGPL/phi thương mại trong lõi.
- Ngoài phạm vi: nhái giọng hoặc dùng tên nghệ sĩ thật để sinh nhạc; nhân bản giọng không có đồng ý; huấn luyện trên nhạc không có giấy phép.
