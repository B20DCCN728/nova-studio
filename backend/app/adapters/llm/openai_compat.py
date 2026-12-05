"""Adapter cho mọi máy chủ nói giao thức OpenAI Chat Completions.

Dùng cho: Ollama, vLLM, LM Studio, llama.cpp server (local) và DeepSeek, Qwen (DashScope),
Gemini (chế độ tương thích), Mistral, xAI, Groq, OpenRouter, OpenAI.
Khác biệt giữa các máy chủ được khai báo trong `OpenAICompatConfig`, không viết nhánh riêng.
"""

import json
from collections.abc import AsyncIterator, Mapping
from dataclasses import dataclass, field
from typing import Any, Literal

import httpx

from app.adapters.llm.http import raise_for_status, sse_events, transport_error
from app.ports.llm import (
    Completion,
    CompletionRequest,
    LLMAuthError,
    LLMOutputError,
    LLMProvider,
    Message,
    StreamEnd,
    StreamEvent,
    TextDelta,
    ToolCall,
    Usage,
    parse_structured,
    schema_instruction,
)
from app.ports.secrets import SecretStore

StructuredMode = Literal["json_schema", "json_object", "prompt"]


@dataclass(frozen=True)
class OpenAICompatConfig:
    name: str
    base_url: str
    # Tên khoá trong SecretStore; None với máy chủ local không cần khoá.
    api_key_name: str | None = None
    structured_output: StructuredMode = "json_schema"
    # Một số máy chủ không hỗ trợ stream_options.include_usage.
    stream_usage: bool = True
    # Model suy luận mới của OpenAI dùng max_completion_tokens.
    max_tokens_field: Literal["max_tokens", "max_completion_tokens"] = "max_tokens"
    timeout_seconds: float = 120.0
    extra_headers: Mapping[str, str] = field(default_factory=dict)
    # Tham số riêng của máy chủ, gộp vào body (vd. Ollama: reasoning_effort=none để tắt suy nghĩ).
    extra_body: Mapping[str, Any] = field(default_factory=dict)


class OpenAICompatibleProvider(LLMProvider):
    def __init__(
        self,
        config: OpenAICompatConfig,
        secrets: SecretStore | None = None,
        client: httpx.AsyncClient | None = None,
    ) -> None:
        self.name = config.name
        self._config = config
        self._secrets = secrets
        self._client = client or httpx.AsyncClient(timeout=config.timeout_seconds)

    # ---- dựng request ---------------------------------------------------

    def _headers(self) -> dict[str, str]:
        headers = {"Content-Type": "application/json", **self._config.extra_headers}
        if self._config.api_key_name:
            key = self._secrets.get(self._config.api_key_name) if self._secrets else None
            if not key:
                raise LLMAuthError(
                    f"{self.name}: chưa cấu hình API key '{self._config.api_key_name}'"
                )
            headers["Authorization"] = f"Bearer {key}"
        return headers

    def _messages(self, request: CompletionRequest) -> list[dict[str, str]]:
        messages = list(request.messages)
        if request.json_schema is not None and self._config.structured_output != "json_schema":
            messages.insert(0, Message("system", schema_instruction(request.json_schema)))
        return [{"role": m.role, "content": m.content} for m in messages]

    def _body(self, request: CompletionRequest, *, stream: bool) -> dict[str, Any]:
        body: dict[str, Any] = {
            "model": request.model,
            "messages": self._messages(request),
            self._config.max_tokens_field: request.max_tokens,
            "stream": stream,
        }
        if request.temperature is not None:
            body["temperature"] = request.temperature
        if request.json_schema is not None:
            mode = self._config.structured_output
            if mode == "json_schema":
                body["response_format"] = {
                    "type": "json_schema",
                    "json_schema": {"name": "output", "schema": request.json_schema},
                }
            elif mode == "json_object":
                body["response_format"] = {"type": "json_object"}
        if request.tools:
            body["tools"] = [
                {
                    "type": "function",
                    "function": {
                        "name": t.name,
                        "description": t.description,
                        "parameters": t.input_schema,
                    },
                }
                for t in request.tools
            ]
        if stream and self._config.stream_usage:
            body["stream_options"] = {"include_usage": True}
        return {**self._config.extra_body, **body}

    def _url(self, path: str) -> str:
        return f"{self._config.base_url.rstrip('/')}/{path}"

    # ---- gọi model ------------------------------------------------------

    async def complete(self, request: CompletionRequest) -> Completion:
        headers = self._headers()
        try:
            response = await self._client.post(
                self._url("chat/completions"),
                headers=headers,
                json=self._body(request, stream=False),
            )
        except httpx.HTTPError as error:
            raise transport_error(error, self.name) from error
        await raise_for_status(response, self.name)
        payload = response.json()
        choice = (payload.get("choices") or [{}])[0]
        message = choice.get("message") or {}
        text = message.get("content") or ""
        usage = payload.get("usage") or {}
        completion = Completion(
            text=text,
            usage=Usage(usage.get("prompt_tokens", 0), usage.get("completion_tokens", 0)),
            stop_reason=choice.get("finish_reason"),
            tool_calls=tuple(self._tool_calls(message.get("tool_calls") or [])),
        )
        if request.json_schema is not None:
            data = parse_structured(text, request.json_schema)
            completion = Completion(**{**completion.__dict__, "data": data})
        return completion

    def _tool_calls(self, raw: list[dict[str, Any]]) -> list[ToolCall]:
        calls = []
        for item in raw:
            function = item.get("function") or {}
            arguments = function.get("arguments") or "{}"
            try:
                parsed = json.loads(arguments) if isinstance(arguments, str) else arguments
            except json.JSONDecodeError as error:
                raise LLMOutputError(f"{self.name}: tham số tool không phải JSON") from error
            calls.append(ToolCall(item.get("id", ""), function.get("name", ""), parsed))
        return calls

    async def stream(self, request: CompletionRequest) -> AsyncIterator[StreamEvent]:
        headers = self._headers()
        usage = Usage()
        stop_reason: str | None = None
        try:
            async with self._client.stream(
                "POST",
                self._url("chat/completions"),
                headers=headers,
                json=self._body(request, stream=True),
            ) as response:
                await raise_for_status(response, self.name)
                async for event in sse_events(response):
                    if event.get("usage"):
                        raw = event["usage"]
                        usage = Usage(raw.get("prompt_tokens", 0), raw.get("completion_tokens", 0))
                    for choice in event.get("choices") or []:
                        delta = (choice.get("delta") or {}).get("content")
                        if delta:
                            yield TextDelta(delta)
                        if choice.get("finish_reason"):
                            stop_reason = choice["finish_reason"]
        except httpx.HTTPError as error:
            raise transport_error(error, self.name) from error
        yield StreamEnd(usage, stop_reason)

    async def list_models(self) -> list[str]:
        try:
            response = await self._client.get(self._url("models"), headers=self._headers())
        except httpx.HTTPError as error:
            raise transport_error(error, self.name) from error
        await raise_for_status(response, self.name)
        return sorted(item["id"] for item in response.json().get("data", []) if "id" in item)
