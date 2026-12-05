"""Provider giả cho test router/API."""

from collections.abc import AsyncIterator

from app.ports.llm import (
    Completion,
    CompletionRequest,
    LLMError,
    LLMProvider,
    StreamEnd,
    StreamEvent,
    TextDelta,
    Usage,
)


class FakeProvider(LLMProvider):
    def __init__(
        self, name: str, *, fail: LLMError | None = None, fail_after_text: bool = False
    ) -> None:
        self.name = name
        self.fail = fail
        self.fail_after_text = fail_after_text
        self.calls: list[str] = []

    async def complete(self, request: CompletionRequest) -> Completion:
        self.calls.append(request.model)
        if self.fail:
            raise self.fail
        return Completion(
            text=f"{self.name}:{request.model}", usage=Usage(1000, 2000), stop_reason="stop"
        )

    async def stream(self, request: CompletionRequest) -> AsyncIterator[StreamEvent]:
        self.calls.append(request.model)
        if self.fail and not self.fail_after_text:
            raise self.fail
        yield TextDelta(f"{self.name} ")
        if self.fail:
            raise self.fail
        yield StreamEnd(Usage(1, 1), "stop")
