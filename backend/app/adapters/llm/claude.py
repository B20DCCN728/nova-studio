"""Adapter Claude qua SDK chính thức `anthropic` (Messages API).

- System message của port → tham số `system` cấp cao nhất.
- JSON schema → `output_config.format` (structured output gốc), vẫn kiểm tra lại bằng jsonschema.
- Không gửi `temperature`: các model Claude hiện tại từ chối tham số lấy mẫu.
- Lỗi SDK được đổi sang hệ lỗi của port.
"""

from collections.abc import AsyncIterator, Callable
from typing import Any

import anthropic

from app.ports.llm import (
    Completion,
    CompletionRequest,
    LLMAuthError,
    LLMBadRequest,
    LLMError,
    LLMOutputError,
    LLMProvider,
    LLMRateLimited,
    LLMUnavailable,
    StreamEnd,
    StreamEvent,
    TextDelta,
    ToolCall,
    Usage,
    parse_structured,
)
from app.ports.secrets import SecretStore

DEFAULT_MODEL = "claude-opus-5-5"
ClientFactory = Callable[[str], anthropic.AsyncAnthropic]


def _default_client(api_key: str) -> anthropic.AsyncAnthropic:
    return anthropic.AsyncAnthropic(api_key=api_key)


def _map_error(error: anthropic.APIError) -> LLMError:
    message = getattr(error, "message", str(error))
    if isinstance(error, anthropic.AuthenticationError | anthropic.PermissionDeniedError):
        return LLMAuthError(message)
    if isinstance(error, anthropic.RateLimitError):
        return LLMRateLimited(message)
    if isinstance(error, anthropic.APIConnectionError):  # gồm cả APITimeoutError
        return LLMUnavailable(f"Không kết nối được Anthropic: {message}")
    if isinstance(error, anthropic.APIStatusError):
        if error.status_code >= 500:
            return LLMUnavailable(message)
        return LLMBadRequest(message)
    return LLMError(message)


class ClaudeProvider(LLMProvider):
    def __init__(
        self,
        secrets: SecretStore,
        *,
        api_key_name: str = "anthropic",
        client_factory: ClientFactory = _default_client,
        name: str = "anthropic",
    ) -> None:
        self.name = name
        self._secrets = secrets
        self._api_key_name = api_key_name
        self._factory = client_factory
        self._client: anthropic.AsyncAnthropic | None = None
        self._client_key: str | None = None

    def _get_client(self) -> anthropic.AsyncAnthropic:
        key = self._secrets.get(self._api_key_name)
        if not key:
            raise LLMAuthError(f"Chưa cấu hình API key '{self._api_key_name}'")
        if self._client is None or key != self._client_key:  # key đổi → tạo client mới
            self._client = self._factory(key)
            self._client_key = key
        return self._client

    def _params(self, request: CompletionRequest) -> dict[str, Any]:
        system = "\n\n".join(m.content for m in request.messages if m.role == "system")
        params: dict[str, Any] = {
            "model": request.model,
            "max_tokens": request.max_tokens,
            "messages": [
                {"role": m.role, "content": m.content}
                for m in request.messages
                if m.role != "system"
            ],
        }
        if system:
            params["system"] = system
        if request.json_schema is not None:
            params["output_config"] = {
                "format": {"type": "json_schema", "schema": request.json_schema}
            }
        if request.tools:
            params["tools"] = [
                {"name": t.name, "description": t.description, "input_schema": t.input_schema}
                for t in request.tools
            ]
        return params

    def _completion(self, message: Any, request: CompletionRequest) -> Completion:
        text = "".join(b.text for b in message.content if b.type == "text")
        calls = tuple(
            ToolCall(id=b.id, name=b.name, arguments=dict(b.input))
            for b in message.content
            if b.type == "tool_use"
        )
        data = None
        if request.json_schema is not None:
            if message.stop_reason == "refusal":
                raise LLMOutputError("Model từ chối trả lời yêu cầu này")
            data = parse_structured(text, request.json_schema)
        usage = Usage(message.usage.input_tokens, message.usage.output_tokens)
        return Completion(
            text=text, usage=usage, stop_reason=message.stop_reason, tool_calls=calls, data=data
        )

    async def complete(self, request: CompletionRequest) -> Completion:
        client = self._get_client()
        try:
            message = await client.messages.create(**self._params(request))
        except anthropic.APIError as error:
            raise _map_error(error) from error
        return self._completion(message, request)

    async def stream(self, request: CompletionRequest) -> AsyncIterator[StreamEvent]:
        client = self._get_client()
        try:
            async with client.messages.stream(**self._params(request)) as stream:
                async for text in stream.text_stream:
                    yield TextDelta(text)
                final = await stream.get_final_message()
        except anthropic.APIError as error:
            raise _map_error(error) from error
        usage = Usage(final.usage.input_tokens, final.usage.output_tokens)
        yield StreamEnd(usage=usage, stop_reason=final.stop_reason)

    async def list_models(self) -> list[str]:
        client = self._get_client()
        try:
            return sorted([model.id async for model in client.models.list()])
        except anthropic.APIError as error:
            raise _map_error(error) from error
