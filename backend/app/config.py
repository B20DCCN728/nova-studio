from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Cấu hình đọc từ biến môi trường có tiền tố `NOVA_` (và file `.env` nếu có)."""

    model_config = SettingsConfigDict(env_prefix="NOVA_", env_file=".env", extra="ignore")

    environment: str = "development"
    cors_origins: list[str] = ["http://localhost:5180", "http://127.0.0.1:5180"]
    # Module bật, dạng "gói.mô_đun:Lớp"; kernel tự sắp thứ tự theo phụ thuộc. Xem app/core.
    modules: list[str] = [
        "app.modules.system:SystemModule",
        "app.modules.secrets:SecretsModule",
        "app.modules.llm:LLMModule",
        "app.modules.studio:StudioModule",
    ]
    models_file: Path = Path(__file__).resolve().parent.parent / "config" / "models.yaml"


@lru_cache
def get_settings() -> Settings:
    return Settings()
