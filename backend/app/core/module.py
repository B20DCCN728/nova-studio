"""Lớp gốc của mọi module chức năng."""

from abc import ABC
from typing import ClassVar

from fastapi import APIRouter

from app.core.container import Container
from app.core.events import EventBus


class Module(ABC):  # noqa: B024 — mọi hook đều tuỳ chọn, ABC để đánh dấu vai trò lớp gốc
    """Module có vòng đời: `register` → `start` → (chạy) → `stop`.

    - `name`: định danh duy nhất, dùng trong `requires` của module khác.
    - `requires`: tên các module phải khởi động trước.
    - `register`: khai báo dịch vụ vào container (chưa được gọi I/O ở đây).
    - `start`/`stop`: mở/đóng tài nguyên (kết nối, tiến trình nền).
    - `routers`: API mà module cung cấp.
    """

    name: ClassVar[str]
    requires: ClassVar[tuple[str, ...]] = ()

    def register(self, container: Container) -> None:  # noqa: B027
        """Đăng ký dịch vụ. Mặc định không làm gì."""

    async def start(self, container: Container, events: EventBus) -> None:  # noqa: B027
        """Khởi động. Mặc định không làm gì."""

    async def stop(self) -> None:  # noqa: B027
        """Dừng. Mặc định không làm gì."""

    def routers(self) -> list[APIRouter]:
        return []
