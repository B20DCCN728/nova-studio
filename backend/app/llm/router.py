"""Router: chọn model theo tác vụ và tự chuyển sang model khác khi lỗi.

Thứ tự ứng viên:
1. Model người dùng ghim (nếu có).
2. Model dùng được (có khoá hoặc local), đủ năng lực, xếp theo độ hợp tier của tác vụ,
   model API trước model local, rồi rẻ trước đắt.
3. Model local luôn nằm cuối danh sách → mất mạng vẫn chạy bằng Ollama.

Chỉ chuyển model với lỗi "thử chỗ khác có thể được" (mất kết nối, hết hạn mức, thiếu/sai khoá,
model không có). Khi stream, chỉ chuyển nếu chưa gửi chữ nào cho người dùng.
"""

from collections.abc import AsyncIterator, Mapping
from dataclasses import dataclass, replace
from typing import Literal

from app.core.events import Event, EventBus
from app.llm.registry import Capability, ModelRegistry, ModelSpec, Tier
from app.ports.llm import (
    Completion,
    CompletionRequest,
    LLMAuthError,
    LLMBadRequest,
    LLMError,
    LLMProvider,
    LLMRateLimited,
    LLMUnavailable,
    StreamEvent,
    TextDelta,
)
from app.ports.secrets import SecretStore

Task = Literal["rhyme", "line", "full_song", "analysis", "chat"]

# Tác vụ → (tier mong muốn, năng lực bắt buộc)
TASKS: dict[Task, tuple[Tier, frozenset[Capability]]] = {
    "rhyme": ("fast", frozenset()),
    "line": ("balanced", frozenset()),
    "full_song": ("strong", frozenset()),
    "analysis": ("balanced", frozenset({"json_schema"})),
    "chat": ("balanced", frozenset({"stream"})),
}
_TIER_ORDER: dict[Tier, int] = {"fast": 0, "balanced": 1, "strong": 2}
# Lỗi mà thử model khác có thể thành công.
RETRYABLE: tuple[type[LLMError], ...] = (
    LLMUnavailable,
    LLMRateLimited,
    LLMAuthError,
    LLMBadRequest,
)


@dataclass(frozen=True)
class ModelRef:
    provider: str
    id: str


@dataclass(frozen=True)
class ModelFallback(Event):
    failed: ModelRef
    error: str
    next: ModelRef


class NoModelAvailable(LLMError):
    """Không còn model nào dùng được cho tác vụ."""


@dataclass(frozen=True)
class Routed:
    completion: Completion
    model: ModelSpec

    @property
    def cost(self) -> float | None:
        usage = self.completion.usage
        return self.model.cost(usage.input_tokens, usage.output_tokens)


class LLMRouter:
    def __init__(
        self,
        registry: ModelRegistry,
        providers: Mapping[str, LLMProvider],
        secrets: SecretStore,
        events: EventBus | None = None,
    ) -> None:
        self._registry = registry
        self._providers = providers
        self._secrets = secrets
        self._events = events

    def is_available(self, model: ModelSpec) -> bool:
        spec = self._registry.providers[model.provider]
        if spec.local or spec.api_key is None:
            return True
        return self._secrets.source(spec.api_key) is not None

    def candidates(
        self,
        task: Task,
        *,
        pinned: ModelRef | None = None,
        require: frozenset[Capability] = frozenset(),
    ) -> list[ModelSpec]:
        tier, needed = TASKS[task]
        needed = needed | require
        usable = [
            m
            for m in self._registry.models
            if needed <= m.capabilities and m.provider in self._providers and self.is_available(m)
        ]

        def rank(m: ModelSpec) -> tuple[bool, int, float]:
            local = self._registry.providers[m.provider].local
            distance = abs(_TIER_ORDER[m.tier] - _TIER_ORDER[tier])
            price = m.price.input + m.price.output if m.price else float("inf")
            return (local, distance, price)

        ordered = sorted(usable, key=rank)
        if pinned is not None:
            chosen = self._registry.get(pinned.provider, pinned.id)
            if chosen is None:
                raise NoModelAvailable(
                    f"Không có model {pinned.provider}/{pinned.id} trong registry"
                )
            ordered = [chosen, *[m for m in ordered if m != chosen]]
        if not ordered:
            raise NoModelAvailable(
                f"Không có model nào dùng được cho tác vụ '{task}'. "
                "Thêm API key hoặc cài Ollama với một model local."
            )
        return ordered

    async def _fallback(self, failed: ModelSpec, error: LLMError, nxt: ModelSpec) -> None:
        if self._events is not None:
            await self._events.publish(
                ModelFallback(
                    ModelRef(failed.provider, failed.id), str(error), ModelRef(nxt.provider, nxt.id)
                )
            )

    async def complete(
        self,
        task: Task,
        request: CompletionRequest,
        *,
        pinned: ModelRef | None = None,
        allow_fallback: bool = True,
    ) -> Routed:
        require: frozenset[Capability] = (
            frozenset({"json_schema"}) if request.json_schema else frozenset()
        )
        models = self.candidates(task, pinned=pinned, require=require)
        if not allow_fallback:
            models = models[:1]
        last: LLMError | None = None
        for index, model in enumerate(models):
            try:
                completion = await self._providers[model.provider].complete(
                    replace(request, model=model.id)
                )
                return Routed(completion, model)
            except RETRYABLE as error:
                last = error
                if index + 1 < len(models):
                    await self._fallback(model, error, models[index + 1])
        raise last if last else NoModelAvailable(f"Không có model cho tác vụ '{task}'")

    async def stream(
        self,
        task: Task,
        request: CompletionRequest,
        *,
        pinned: ModelRef | None = None,
        allow_fallback: bool = True,
    ) -> AsyncIterator[tuple[ModelSpec, StreamEvent]]:
        models = self.candidates(task, pinned=pinned, require=frozenset({"stream"}))
        if not allow_fallback:
            models = models[:1]
        for index, model in enumerate(models):
            started = False
            try:
                async for event in self._providers[model.provider].stream(
                    replace(request, model=model.id)
                ):
                    started = started or isinstance(event, TextDelta)
                    yield model, event
                return
            except RETRYABLE as error:
                if started or index + 1 == len(models):
                    raise
                await self._fallback(model, error, models[index + 1])
