"""Module quản lý API key của các nhà cung cấp LLM/âm thanh.

Không có endpoint nào trả về giá trị khoá. App chỉ lắng nghe 127.0.0.1 và CORS giới hạn
origin của frontend; PUT kèm JSON luôn qua preflight nên trang lạ không ghi khoá được.
"""

from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Response, status
from pydantic import BaseModel, Field

from app.adapters.secrets import ChainedSecretStore, EnvSecretStore, KeyringSecretStore
from app.core import Container, Module
from app.core.deps import inject
from app.ports.secrets import SecretStore, SecretStoreUnavailable

PROVIDERS = ("anthropic", "openai", "gemini", "deepseek", "dashscope", "openrouter")
Provider = Literal["anthropic", "openai", "gemini", "deepseek", "dashscope", "openrouter"]


class SecretStatus(BaseModel):
    provider: str
    configured: bool
    source: str | None


class SecretIn(BaseModel):
    value: str = Field(min_length=8, max_length=512)

    def __repr__(self) -> str:  # không để lộ khoá khi bị in/log
        return "SecretIn(value=***)"


class SecretsModule(Module):
    name = "secrets"

    def __init__(self, store: SecretStore | None = None) -> None:
        self._store = store

    def register(self, container: Container) -> None:
        store = self._store
        container.register(
            SecretStore,
            lambda _: store or ChainedSecretStore(KeyringSecretStore(), EnvSecretStore()),
        )

    def routers(self) -> list[APIRouter]:
        router = APIRouter(prefix="/secrets", tags=["secrets"])
        Store = Annotated[SecretStore, inject(SecretStore)]

        @router.get("")
        def list_secrets(store: Store) -> list[SecretStatus]:
            statuses = []
            for provider in PROVIDERS:
                source = store.source(provider)
                statuses.append(
                    SecretStatus(provider=provider, configured=source is not None, source=source)
                )
            return statuses

        @router.put("/{provider}", status_code=status.HTTP_204_NO_CONTENT)
        def set_secret(provider: Provider, body: SecretIn, store: Store) -> Response:
            try:
                store.set(provider, body.value.strip())
            except SecretStoreUnavailable as error:
                raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(error)) from None
            return Response(status_code=status.HTTP_204_NO_CONTENT)

        @router.delete("/{provider}", status_code=status.HTTP_204_NO_CONTENT)
        def delete_secret(provider: Provider, store: Store) -> Response:
            try:
                store.delete(provider)
            except SecretStoreUnavailable as error:
                raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(error)) from None
            return Response(status_code=status.HTTP_204_NO_CONTENT)

        return [router]
