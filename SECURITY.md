# Chính sách bảo mật

## Báo lỗi bảo mật

Xin **đừng** mở issue công khai cho lỗ hổng bảo mật. Hãy dùng
[Private vulnerability reporting](https://github.com/B20DCCN728/nova-studio/security/advisories/new)
của GitHub. Chúng tôi sẽ phản hồi trong vòng 7 ngày.

## Phạm vi

Nova Studio là ứng dụng local-first, mặc định chỉ nghe trên `127.0.0.1`. Các điểm nhạy cảm:

- **Khoá API**: lưu trong keychain hệ điều hành (hoặc `.env`), không được ghi log và không được trả về qua API.
- **Upload**: file âm thanh/ảnh được kiểm tra kích thước và định dạng trước khi xử lý bằng FFmpeg/Pillow.
- **LLM**: nội dung gửi tới nhà cung cấp cloud chỉ gồm những gì người dùng nhập và ngữ cảnh dự án.

Đừng mở backend ra Internet khi chưa đặt sau lớp xác thực.
