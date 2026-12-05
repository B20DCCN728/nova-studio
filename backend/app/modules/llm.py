"""Module LLM: nạp model registry, dựng provider cho từng nhà cung cấp, API tra cứu model."""

import json
from collections.abc import AsyncIterator
from typing import Annotated, Any

from fastapi import APIRouter, HTTPException, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from app.config import Settings
from app.core import Container, EventBus, Module
from app.core.deps import inject
from app.llm.registry import Capability, ModelRegistry, Tier, build_provider
from app.llm.router import LLMRouter, ModelRef, NoModelAvailable, Task
from app.ports.llm import (
    CompletionRequest,
    LLMAuthError,
    LLMError,
    LLMOutputError,
    LLMProvider,
    LLMRateLimited,
    Message,
    Role,
    StreamEnd,
    TextDelta,
)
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


class MessageIn(BaseModel):
    role: Role
    content: str = Field(max_length=200_000)


class ModelRefIn(BaseModel):
    provider: str
    id: str


class CompleteIn(BaseModel):
    task: Task = "chat"
    messages: list[MessageIn] = Field(min_length=1, max_length=500)
    model: ModelRefIn | None = None
    allow_fallback: bool = True
    max_tokens: int = Field(default=1024, ge=1, le=64_000)
    json_schema: dict[str, Any] | None = None


class CompleteOut(BaseModel):
    text: str
    data: Any = None
    provider: str
    model: str
    input_tokens: int
    output_tokens: int
    cost_usd: float | None
    stop_reason: str | None


def http_error(error: LLMError) -> HTTPException:
    if isinstance(error, NoModelAvailable):
        return HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(error))
    if isinstance(error, LLMRateLimited):
        return HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, str(error))
    if isinstance(error, LLMAuthError | LLMOutputError):
        return HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(error))
    return HTTPException(status.HTTP_502_BAD_GATEWAY, str(error))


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

        container.register(
            LLMRouter,
            lambda c: LLMRouter(
                c.resolve(ModelRegistry),
                c.resolve(LLMProviders),
                c.resolve(SecretStore),
                c.resolve(EventBus),
            ),
        )

    async def start(self, container: Container, events: EventBus) -> None:
        container.resolve(LLMProviders)  # nạp registry ngay khi khởi động để lỗi YAML lộ sớm

    def routers(self) -> list[APIRouter]:
        router = APIRouter(prefix="/llm", tags=["llm"])
        Registry = Annotated[ModelRegistry, inject(ModelRegistry)]
        Store = Annotated[SecretStore, inject(SecretStore)]
        Providers = Annotated[LLMProviders, inject(LLMProviders)]
        Router = Annotated[LLMRouter, inject(LLMRouter)]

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

        @router.post("/complete")
        async def complete(body: CompleteIn, llm: Router) -> CompleteOut:
            request = CompletionRequest(
                model="",
                messages=tuple(Message(m.role, m.content) for m in body.messages),
                max_tokens=body.max_tokens,
                json_schema=body.json_schema,
            )
            pinned = ModelRef(body.model.provider, body.model.id) if body.model else None
            try:
                routed = await llm.complete(
                    body.task, request, pinned=pinned, allow_fallback=body.allow_fallback
                )
            except LLMError as error:
                raise http_error(error) from None
            usage = routed.completion.usage
            return CompleteOut(
                text=routed.completion.text,
                data=routed.completion.data,
                provider=routed.model.provider,
                model=routed.model.id,
                input_tokens=usage.input_tokens,
                output_tokens=usage.output_tokens,
                cost_usd=routed.cost,
                stop_reason=routed.completion.stop_reason,
            )

        @router.post("/stream")
        async def stream(body: CompleteIn, llm: Router) -> StreamingResponse:
            """SSE: `model` (đổi khi fallback), `delta`, `end`, `error`."""
            request = CompletionRequest(
                model="",
                messages=tuple(Message(m.role, m.content) for m in body.messages),
                max_tokens=body.max_tokens,
            )
            pinned = ModelRef(body.model.provider, body.model.id) if body.model else None
            try:  # lỗi chọn model báo ngay bằng mã HTTP, trước khi mở stream
                llm.candidates(body.task, pinned=pinned)
            except LLMError as error:
                raise http_error(error) from None

            def sse(event: str, data: dict[str, Any]) -> str:
                return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"

            async def events() -> AsyncIterator[str]:
                current = None
                try:
                    async for model, event in llm.stream(
                        body.task, request, pinned=pinned, allow_fallback=body.allow_fallback
                    ):
                        if model is not current:
                            current = model
                            yield sse("model", {"provider": model.provider, "model": model.id})
                        if isinstance(event, TextDelta):
                            yield sse("delta", {"text": event.text})
                        elif isinstance(event, StreamEnd):
                            usage = event.usage
                            yield sse(
                                "end",
                                {
                                    "input_tokens": usage.input_tokens,
                                    "output_tokens": usage.output_tokens,
                                    "cost_usd": model.cost(usage.input_tokens, usage.output_tokens),
                                    "stop_reason": event.stop_reason,
                                },
                            )
                except LLMError as error:
                    yield sse("error", {"message": str(error)})

            return StreamingResponse(
                events(), media_type="text/event-stream", headers={"Cache-Control": "no-cache"}
            )

        return [router]
