from abc import ABC, abstractmethod


class SecretStoreUnavailable(Exception):
    """Kho bí mật không dùng được (không có keychain, hoặc kho chỉ đọc)."""


class SecretStore(ABC):
    """Nơi lưu API key. Giá trị không bao giờ được trả qua API hay ghi log."""

    label: str = "secret"

    @abstractmethod
    def get(self, name: str) -> str | None: ...

    @abstractmethod
    def set(self, name: str, value: str) -> None: ...

    @abstractmethod
    def delete(self, name: str) -> None: ...

    def source(self, name: str) -> str | None:
        """Tên kho đang giữ khoá `name` (để hiển thị), hoặc None nếu chưa có."""
        return self.label if self.get(name) else None
