# Đóng góp cho Nova Studio 🎛️

Cảm ơn bạn đã ghé! Mọi đóng góp — sửa lỗi, tính năng, preset dòng nhạc, tài liệu — đều quý.

## Thiết lập

```bash
cp .env.example .env
cd backend  && uv sync
cd frontend && pnpm install
```

Chạy dev: `make dev-backend` (cổng 8010) và `make dev-frontend` (cổng 5180).

## Quy trình

1. Tạo nhánh từ `main`: `feat/<tên-ngắn>`, `fix/<tên-ngắn>`, `docs/<tên-ngắn>`.
2. Commit nhỏ, mỗi commit một ý, **kèm test** cho hành vi mới.
3. Chạy `make check` cho tới khi xanh:
   - Backend: `ruff check`, `ruff format --check`, `mypy` (strict cho code lõi), `pytest`.
   - Frontend: `tsc`, `vitest`, `vite build`.
4. Mở Pull Request, mô tả *vì sao* và cách kiểm tra.

## Nguyên tắc kiến trúc

- **Ports & adapters**: module chỉ phụ thuộc port (interface) trong `backend/app/ports`; adapter cụ thể đăng ký qua DI container.
- Thêm model LLM mới: sửa `backend/config/models.yaml`, không cần sửa code.
- Thêm thư viện: kiểm tra license trước — **không dùng AGPL hoặc giấy phép phi thương mại trong lõi**.

## Bảo mật & dữ liệu

- Không bao giờ commit khoá API hay `.env`. Dùng keychain hoặc `.env` (đã ignore) và cập nhật `.env.example`.
- Dữ liệu mẫu phải là dữ liệu tổng hợp hoặc sáng tác gốc.

## AI có trách nhiệm

Không nhận tính năng nhái giọng hay dùng tên nghệ sĩ thật để sinh nhạc, nhân bản giọng khi chưa có đồng ý,
hoặc huấn luyện trên nhạc không có giấy phép.
