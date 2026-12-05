import json
from collections.abc import Callable
from typing import Any

import httpx
import pytest

from app.adapters.llm.openai_compat import OpenAICompatConfig, OpenAICompatibleProvider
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

Handler = Callable[[httpx.Request], httpx.Response]
SCHEMA = {
    "type": "object",
    "properties": {"rhymes": {"type": "array", "items": {"type": "string"}}},
    "required": ["rhymes"],
}


def provider(
    handler: Handler, *, key: str | None = "deepseek", **config: Any
) -> tuple[OpenAICompatibleProvider, list[httpx.Request]]:
    seen: list[httpx.Request] = []

    def record(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return handler(request)

    secrets = MemorySecretStore()
    secrets.set("deepseek", "sk-test-123456")
    cfg = OpenAICompatConfig(
        name="test", base_url="https://api.test/v1/", api_key_name=key, **config
    )
    client = httpx.AsyncClient(transport=httpx.MockTransport(record))
    return OpenAICompatibleProvider(cfg, secrets, client), seen


def chat(text: str, **extra: Any) -> httpx.Response:
    message: dict[str, Any] = {"role": "assistant", "content": text, **extra}
    return httpx.Response(
        200,
        json={
            "choices": [{"message": message, "finish_reason": "stop"}],
            "usage": {"prompt_tokens": 12, "completion_tokens": 5},
        },
    )


REQ = CompletionRequest(model="m1", messages=(Message("user", "vần với 'mưa'"),), max_tokens=64)


async def test_complete_sends_openai_body_and_parses_reply() -> None:
    p, seen = provider(lambda _: chat("đưa, thưa"))
    result = await p.complete(REQ)
    assert result.text == "đưa, thưa"
    assert (result.usage.input_tokens, result.usage.output_tokens) == (12, 5)
    assert result.stop_reason == "stop"
    request = seen[0]
    assert str(request.url) == "https://api.test/v1/chat/completions"
    assert request.headers["Authorization"] == "Bearer sk-test-123456"
    body = json.loads(request.content)
    assert body == {
        "model": "m1",
        "messages": [{"role": "user", "content": "vần với 'mưa'"}],
        "max_tokens": 64,
        "stream": False,
    }


async def test_local_server_needs_no_key_and_custom_token_field() -> None:
    p, seen = provider(lambda _: chat("ok"), key=None, max_tokens_field="max_completion_tokens")
    await p.complete(REQ)
    assert "Authorization" not in seen[0].headers
    assert json.loads(seen[0].content)["max_completion_tokens"] == 64


async def test_missing_key_fails_before_any_request() -> None:
    p, seen = provider(lambda _: chat("x"), key="openai")
    with pytest.raises(LLMAuthError, match="chưa cấu hình"):
        await p.complete(REQ)
    assert seen == []


async def test_json_schema_mode_validates_output() -> None:
    req = CompletionRequest(model="m1", messages=REQ.messages, json_schema=SCHEMA)
    p, seen = provider(lambda _: chat('```json\n{"rhymes": ["đưa", "thưa"]}\n```'))
    result = await p.complete(req)
    assert result.data == {"rhymes": ["đưa", "thưa"]}
    body = json.loads(seen[0].content)
    assert body["response_format"]["type"] == "json_schema"
    assert body["response_format"]["json_schema"]["schema"] == SCHEMA


@pytest.mark.parametrize("bad", ["không phải json", '{"rhymes": "một chuỗi"}'])
async def test_invalid_structured_output_raises(bad: str) -> None:
    req = CompletionRequest(model="m1", messages=REQ.messages, json_schema=SCHEMA)
    p, _ = provider(lambda _: chat(bad))
    with pytest.raises(LLMOutputError):
        await p.complete(req)


@pytest.mark.parametrize(
    ("mode", "response_format"), [("json_object", {"type": "json_object"}), ("prompt", None)]
)
async def test_fallback_structured_modes_put_schema_in_system_prompt(
    mode: str, response_format: dict[str, str] | None
) -> None:
    req = CompletionRequest(model="m1", messages=REQ.messages, json_schema=SCHEMA)
    p, seen = provider(lambda _: chat('{"rhymes": []}'), structured_output=mode)
    await p.complete(req)
    body = json.loads(seen[0].content)
    assert body.get("response_format") == response_format
    assert body["messages"][0]["role"] == "system"
    assert '"rhymes"' in body["messages"][0]["content"]


async def test_tool_calls_are_parsed() -> None:
    tool = ToolSpec(
        "find_rhymes", "Tìm từ vần", {"type": "object", "properties": {"word": {"type": "string"}}}
    )
    req = CompletionRequest(model="m1", messages=REQ.messages, tools=(tool,))
    calls = [
        {
            "id": "c1",
            "type": "function",
            "function": {"name": "find_rhymes", "arguments": '{"word": "mưa"}'},
        }
    ]
    p, seen = provider(lambda _: chat("", tool_calls=calls))
    result = await p.complete(req)
    assert result.tool_calls[0].name == "find_rhymes"
    assert result.tool_calls[0].arguments == {"word": "mưa"}
    assert json.loads(seen[0].content)["tools"][0]["function"]["name"] == "find_rhymes"


def sse(*events: dict[str, Any]) -> httpx.Response:
    lines = [f"data: {json.dumps(e, ensure_ascii=False)}\n\n" for e in events] + [
        "data: [DONE]\n\n"
    ]
    return httpx.Response(
        200, headers={"content-type": "text/event-stream"}, content="".join(lines).encode()
    )


async def test_stream_yields_deltas_then_end_with_usage() -> None:
    p, seen = provider(
        lambda _: sse(
            {"choices": [{"delta": {"role": "assistant"}}]},
            {"choices": [{"delta": {"content": "Mưa "}}]},
            {"choices": [{"delta": {"content": "rơi"}, "finish_reason": "stop"}]},
            {"choices": [], "usage": {"prompt_tokens": 3, "completion_tokens": 2}},
        )
    )
    events = [e async for e in p.stream(REQ)]
    assert [e.text for e in events if isinstance(e, TextDelta)] == ["Mưa ", "rơi"]
    end = events[-1]
    assert isinstance(end, StreamEnd)
    assert (end.usage.input_tokens, end.usage.output_tokens, end.stop_reason) == (3, 2, "stop")
    body = json.loads(seen[0].content)
    assert body["stream"] is True and body["stream_options"] == {"include_usage": True}


@pytest.mark.parametrize(
    ("status", "error"),
    [(401, LLMAuthError), (429, LLMRateLimited), (404, LLMBadRequest), (503, LLMUnavailable)],
)
async def test_http_errors_map_to_typed_errors(status: int, error: type[Exception]) -> None:
    p, _ = provider(lambda _: httpx.Response(status, json={"error": {"message": "lý do"}}))
    with pytest.raises(error, match="lý do"):
        await p.complete(REQ)
    with pytest.raises(error):
        _ = [e async for e in p.stream(REQ)]


async def test_connection_error_is_unavailable() -> None:
    def fail(_: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("refused")

    p, _ = provider(fail)
    with pytest.raises(LLMUnavailable, match="không kết nối"):
        await p.complete(REQ)


async def test_list_models() -> None:
    p, seen = provider(lambda _: httpx.Response(200, json={"data": [{"id": "b"}, {"id": "a"}]}))
    assert await p.list_models() == ["a", "b"]
    assert str(seen[0].url) == "https://api.test/v1/models"


async def test_extra_body_is_merged_but_cannot_override_core_fields() -> None:
    p, seen = provider(
        lambda _: chat("ok"), extra_body={"reasoning_effort": "none", "model": "evil"}
    )
    await p.complete(REQ)
    body = json.loads(seen[0].content)
    assert body["reasoning_effort"] == "none"
    assert body["model"] == "m1"
