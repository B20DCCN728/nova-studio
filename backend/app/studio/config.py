"""Cấu hình module studio (dự án, track, ảnh, phân tích). Biến môi trường tiền tố NOVA_."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[2]  # thư mục backend/


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="NOVA_", env_file=str(ROOT / ".env"), env_file_encoding="utf-8", extra="ignore"
    )

    environment: str = "development"
    database_url: str = f"sqlite:///{(ROOT / 'storage' / 'nova_studio.db').as_posix()}"
    storage_dir: str = str(ROOT / "storage")
    max_upload_mb: int = 50
    max_image_mb: int = 15
    auto_hls: bool = False
    max_analysis_seconds: float = 600

    @property
    def app_env(self) -> str:
        return self.environment

    @property
    def storage_path(self) -> Path:
        p = Path(self.storage_dir)
        return p if p.is_absolute() else (ROOT / p)

    @property
    def uploads_path(self) -> Path:
        return self.storage_path / "uploads"

    @property
    def resolved_database_url(self) -> str:
        url = self.database_url
        # Đường dẫn sqlite tương đối tính từ thư mục backend, không phụ thuộc thư mục chạy lệnh.
        if (
            url.startswith("sqlite:///")
            and not url.startswith("sqlite:////")
            and url[10:12] != ":/"
        ):
            rel = url[len("sqlite:///") :]
            if rel.startswith("./") or not Path(rel).is_absolute():
                return f"sqlite:///{(ROOT / rel).resolve().as_posix()}"
        return url


@lru_cache
def get_settings() -> Settings:
    return Settings()


def media_root() -> Path:
    return get_settings().storage_path / "media"
