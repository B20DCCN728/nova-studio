"""Module LLM: nạp model registry, dựng provider cho từng nhà cung cấp, API tra cứu model."""

from typing import Annotated

from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel

from app.config import Settings
from app.core import Container, EventBus, Module
from app.core.deps import inject
from app.llm.registry import Capability, ModelRegistry, Tier, build_provider
from app.ports.llm import LLMError, LLMProvider
from app.ports.secrets import SecretStore


class LLMProviders(dict[str, LLMProvider]):
    """Provider đã dựng, theo tên nhà cung cấp trong registry."""


class ModelOut(BaseModel):
    id: str
    provider: str
    label: str
    tier: Tier
    capabilities: list[Capability]
    context_window: int | None
    price_input: float | None
    price_output: float | None
    local: bool
    # Có khoá (hoặc là model local) — chưa đảm bảo máy chủ local đang chạy.
    available: bool


class LLMModule(Module):
    name = "llm"
    requires = ("secrets",)

    def __init__(self, registry: ModelRegistry | None = None) -> None:
        self._registry = registry

    def register(self, container: Container) -> None:
        preset = self._registry
        container.register(
            ModelRegistry, lambda c: preset or ModelRegistry.load(c.resolve(Settings).models_file)
        )
        container.register(
            LLMProviders,
            lambda c: LLMProviders(
                {
                    name: build_provider(name, spec, c.resolve(SecretStore))
                    for name, spec in c.resolve(ModelRegistry).providers.items()
                }
            ),
        )

    async def start(self, container: Container, events: EventBus) -> None:
        container.resolve(LLMProviders)  # nạp registry ngay khi khởi động để lỗi YAML lộ sớm

    def routers(self) -> list[APIRouter]:
        router = APIRouter(prefix="/llm", tags=["llm"])
        Registry = Annotated[ModelRegistry, inject(ModelRegistry)]
        Store = Annotated[SecretStore, inject(SecretStore)]
        Providers = Annotated[LLMProviders, inject(LLMProviders)]

        @router.get("/models")
        def list_models(registry: Registry, store: Store) -> list[ModelOut]:
            out = []
            for model in registry.models:
                spec = registry.providers[model.provider]
                key = spec.api_key
                out.append(
                    ModelOut(
                        id=model.id,
                        provider=model.provider,
                        label=model.label,
                        tier=model.tier,
                        capabilities=sorted(model.capabilities),
                        context_window=model.context_window,
                        price_input=model.price.input if model.price else None,
                        price_output=model.price.output if model.price else None,
                        local=spec.local,
                        available=spec.local or key is None or store.source(key) is not None,
                    )
                )
            return out

        @router.get("/providers/{provider}/models")
        async def discover_models(provider: str, providers: Providers) -> list[str]:
            if provider not in providers:
                raise HTTPException(status.HTTP_404_NOT_FOUND, "Không có nhà cung cấp này")
            try:
                return await providers[provider].list_models()
            except LLMError as error:
                raise HTTPException(status.HTTP_502_BAD_GATEWAY, str(error)) from None

        return [router]
