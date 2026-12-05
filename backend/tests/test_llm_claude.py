import json
from collections.abc import Callable
from typing import Any

import anthropic
import httpx2
import pytest

from app.adapters.llm.claude import ClaudeProvider
from app.adapters.secrets import MemorySecretStore
from app.ports.llm import (
    CompletionRequest,
    LLMAuthError,
    LLMBadRequest,
    LLMOutputError,
    LLMRateLimited,
    LLMUnavailable,
    Message,
    StreamEnd,
    TextDelta,
    ToolSpec,
)

Handler = Callable[[httpx2.Request], httpx2.Response]
SCHEMA = {
    "type": "object",
    "properties": {"rhymes": {"type": "array", "items": {"type": "string"}}},
    "required": ["rhymes"],
    "additionalProperties": False,
}
REQ = CompletionRequest(
    model="claude-opus-5-5",
    messages=(Message("system", "Bạn là trợ lý viết lời."), Message("user", "vần với 'mưa'")),
    max_tokens=64,
    temperature=0.7,
)


def provider(
    handler: Handler, *, key: str | None = "sk-ant-test"
) -> tuple[ClaudeProvider, list[httpx2.Request]]:
    seen: list[httpx2.Request] = []

    def record(request: httpx2.Request) -> httpx2.Response:
        seen.append(request)
        return handler(request)

    def factory(api_key: str) -> anthropic.AsyncAnthropic:
        transport = httpx2.MockTransport(record)
        return anthropic.AsyncAnthropic(
            api_key=api_key,
            max_retries=0,
            http_client=anthropic.DefaultAsyncHttpxClient(transport=transport),
        )

    secrets = MemorySecretStore()
    if key:
        secrets.set("anthropic", key)
    return ClaudeProvider(secrets, client_factory=factory), seen


def message(*content: dict[str, Any], stop: str = "end_turn") -> httpx2.Response:
    return httpx2.Response(
        200,
        json={
            "id": "msg_1",
            "type": "message",
            "role": "assistant",
            "model": "claude-opus-5-5",
            "content": list(content),
            "stop_reason": stop,
            "stop_sequence": None,
            "usage": {"input_tokens": 20, "output_tokens": 6},
        },
    )


def text(value: str) -> dict[str, Any]:
    return {"type": "text", "text": value}


async def test_complete_maps_system_and_drops_temperature() -> None:
    p, seen = provider(lambda _: message(text("đưa, thưa")))
    result = await p.complete(REQ)
    assert result.text == "đưa, thưa"
    assert (result.usage.input_tokens, result.usage.output_tokens, result.stop_reason) == (
        20,
        6,
        "end_turn",
    )
    request = seen[0]
    assert request.url.path == "/v1/messages"
    assert request.headers["authorization"] == "Bearer sk-ant-test"
    assert "anthropic-version" in request.headers
    body = json.loads(request.content)
    assert body["system"] == "Bạn là trợ lý viết lời."
    assert body["messages"] == [{"role": "user", "content": "vần với 'mưa'"}]
    assert "temperature" not in body


async def test_missing_key_fails_before_request() -> None:
    p, seen = provider(lambda _: message(text("x")), key=None)
    with pytest.raises(LLMAuthError, match="Chưa cấu hình"):
        await p.complete(REQ)
    assert seen == []


async def test_structured_output_uses_output_config() -> None:
    req = CompletionRequest(model="claude-opus-5-5", messages=REQ.messages, json_schema=SCHEMA)
    p, seen = provider(lambda _: message(text('{"rhymes": ["đưa", "thưa"]}')))
    result = await p.complete(req)
    assert result.data == {"rhymes": ["đưa", "thưa"]}
    body = json.loads(seen[0].content)
    assert body["output_config"] == {"format": {"type": "json_schema", "schema": SCHEMA}}


async def test_refusal_with_schema_is_output_error() -> None:
    req = CompletionRequest(model="claude-opus-5-5", messages=REQ.messages, json_schema=SCHEMA)
    p, _ = provider(lambda _: message(text(""), stop="refusal"))
    with pytest.raises(LLMOutputError, match="từ chối"):
        await p.complete(req)


async def test_tool_use_blocks_become_tool_calls() -> None:
    tool = ToolSpec(
        "find_rhymes", "Tìm từ vần", {"type": "object", "properties": {"word": {"type": "string"}}}
    )
    req = CompletionRequest(model="claude-opus-5-5", messages=REQ.messages, tools=(tool,))
    block = {"type": "tool_use", "id": "toolu_1", "name": "find_rhymes", "input": {"word": "mưa"}}
    p, seen = provider(lambda _: message(text("Để mình tìm."), block, stop="tool_use"))
    result = await p.complete(req)
    assert result.tool_calls[0].name == "find_rhymes"
    assert result.tool_calls[0].arguments == {"word": "mưa"}
    assert json.loads(seen[0].content)["tools"][0]["input_schema"] == tool.input_schema


def sse(*events: dict[str, Any]) -> httpx2.Response:
    body = "".join(
        f"event: {e['type']}\ndata: {json.dumps(e, ensure_ascii=False)}\n\n" for e in events
    )
    return httpx2.Response(
        200, headers={"content-type": "text/event-stream"}, content=body.encode()
    )


async def test_stream_yields_text_then_end() -> None:
    start = {
        "type": "message_start",
        "message": {
            "id": "msg_1",
            "type": "message",
            "role": "assistant",
            "model": "claude-opus-5-5",
            "content": [],
            "stop_reason": None,
            "stop_sequence": None,
            "usage": {"input_tokens": 9, "output_tokens": 1},
        },
    }
    p, _ = provider(
        lambda _: sse(
            start,
            {
                "type": "content_block_start",
                "index": 0,
                "content_block": {"type": "text", "text": ""},
            },
            {
                "type": "content_block_delta",
                "index": 0,
                "delta": {"type": "text_delta", "text": "Mưa "},
            },
            {
                "type": "content_block_delta",
                "index": 0,
                "delta": {"type": "text_delta", "text": "rơi"},
            },
            {"type": "content_block_stop", "index": 0},
            {
                "type": "message_delta",
                "delta": {"stop_reason": "end_turn", "stop_sequence": None},
                "usage": {"output_tokens": 4},
            },
            {"type": "message_stop"},
        )
    )
    events = [e async for e in p.stream(REQ)]
    assert [e.text for e in events if isinstance(e, TextDelta)] == ["Mưa ", "rơi"]
    end = events[-1]
    assert isinstance(end, StreamEnd)
    assert (end.usage.input_tokens, end.usage.output_tokens, end.stop_reason) == (9, 4, "end_turn")


@pytest.mark.parametrize(
    ("status", "kind", "error"),
    [
        (401, "authentication_error", LLMAuthError),
        (429, "rate_limit_error", LLMRateLimited),
        (400, "invalid_request_error", LLMBadRequest),
        (529, "overloaded_error", LLMUnavailable),
    ],
)
async def test_errors_are_mapped(status: int, kind: str, error: type[Exception]) -> None:
    p, _ = provider(
        lambda _: httpx2.Response(
            status, json={"type": "error", "error": {"type": kind, "message": "lý do"}}
        )
    )
    with pytest.raises(error):
        await p.complete(REQ)
    with pytest.raises(error):
        _ = [e async for e in p.stream(REQ)]


async def test_connection_error_is_unavailable() -> None:
    def fail(_: httpx2.Request) -> httpx2.Response:
        raise httpx2.ConnectError("refused")

    p, _ = provider(fail)
    with pytest.raises(LLMUnavailable):
        await p.complete(REQ)


async def test_key_rotation_rebuilds_client() -> None:
    p, seen = provider(lambda _: message(text("ok")))
    await p.complete(REQ)
    p._secrets.set("anthropic", "sk-ant-new")
    await p.complete(REQ)
    assert [r.headers["authorization"] for r in seen] == ["Bearer sk-ant-test", "Bearer sk-ant-new"]


async def test_list_models() -> None:
    page = {
        "data": [
            {
                "type": "model",
                "id": "claude-sonnet-5-5",
                "display_name": "S",
                "created_at": "2026-01-01T00:00:00Z",
            },
            {
                "type": "model",
                "id": "claude-opus-5-5",
                "display_name": "O",
                "created_at": "2026-01-01T00:00:00Z",
            },
        ],
        "has_more": False,
        "first_id": "a",
        "last_id": "b",
    }
    p, _ = provider(lambda _: httpx2.Response(200, json=page))
    assert await p.list_models() == ["claude-opus-5-5", "claude-sonnet-5-5"]
