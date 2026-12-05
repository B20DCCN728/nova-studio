import pytest
from fastapi.testclient import TestClient

from app.adapters.secrets import MemorySecretStore
from app.core import Event, EventBus, Kernel
from app.llm.registry import ModelRegistry
from app.llm.router import LLMRouter, ModelFallback, ModelRef, NoModelAvailable
from app.main import create_app
from app.modules.llm import LLMModule, LLMProviders
from app.modules.secrets import SecretsModule
from app.ports.llm import (
    CompletionRequest,
    LLMBadRequest,
    LLMOutputError,
    LLMRateLimited,
    LLMUnavailable,
    Message,
    StreamEnd,
    TextDelta,
)
from tests.fakes import FakeProvider

REGISTRY = ModelRegistry.from_yaml(
    """
providers:
  cloud: {kind: openai_compat, base_url: "https://cloud.test/v1", api_key: cloud}
  cheap: {kind: openai_compat, base_url: "https://cheap.test/v1", api_key: cheap}
  ollama: {kind: openai_compat, base_url: "http://127.0.0.1:9/v1", local: true}
models:
  - {id: big, provider: cloud, label: Big, tier: strong, capabilities: [stream, json_schema],
     price: {input: 5, output: 25}}
  - {id: mid, provider: cloud, label: Mid, tier: balanced, capabilities: [stream, json_schema],
     price: {input: 2, output: 10}}
  - {id: small, provider: cloud, label: Small, tier: fast, capabilities: [stream],
     price: {input: 1, output: 5}}
  - {id: tiny, provider: cheap, label: Tiny, tier: fast, capabilities: [stream],
     price: {input: 0.1, output: 0.5}}
  - {id: "qwen3:4b", provider: ollama, label: Local, tier: balanced,
     capabilities: [stream, json_schema], price: {input: 0, output: 0}}
""",
    env={},
)
REQ = CompletionRequest(model="", messages=(Message("user", "vần với mưa"),))


def setup(*keys: str, **fail: object) -> tuple[LLMRouter, dict[str, FakeProvider], list[Event]]:
    secrets = MemorySecretStore()
    for key in keys:
        secrets.set(key, "sk-0123456789")
    providers = {
        name: FakeProvider(name, fail=fail.get(name), fail_after_text=bool(fail.get("after_text")))  # type: ignore[arg-type]
        for name in ("cloud", "cheap", "ollama")
    }
    events = EventBus()
    seen: list[Event] = []

    async def record(event: ModelFallback) -> None:
        seen.append(event)

    events.subscribe(ModelFallback, record)
    return LLMRouter(REGISTRY, providers, secrets, events), providers, seen


def ids(router: LLMRouter, task: str, **kw: object) -> list[str]:
    return [m.id for m in router.candidates(task, **kw)]  # type: ignore[arg-type]


def test_task_picks_matching_tier_and_local_last() -> None:
    router, _, _ = setup("cloud", "cheap")
    assert ids(router, "rhyme") == ["tiny", "small", "mid", "big", "qwen3:4b"]
    assert ids(router, "full_song")[0] == "big"
    assert ids(router, "line")[0] == "mid"
    assert ids(router, "full_song")[-1] == "qwen3:4b"


def test_capabilities_filter_and_missing_keys() -> None:
    router, _, _ = setup("cloud")
    assert ids(router, "analysis") == ["mid", "big", "qwen3:4b"]  # cần json_schema
    no_keys, _, _ = setup()
    assert ids(no_keys, "full_song") == ["qwen3:4b"]


def test_pinned_model_goes_first_and_unknown_pin_fails() -> None:
    router, _, _ = setup("cloud", "cheap")
    assert ids(router, "rhyme", pinned=ModelRef("cloud", "big"))[:2] == ["big", "tiny"]
    with pytest.raises(NoModelAvailable):
        router.candidates("rhyme", pinned=ModelRef("cloud", "ghost"))


async def test_offline_falls_back_to_local_and_publishes_events() -> None:
    down = LLMUnavailable("mất mạng")
    router, providers, events = setup("cloud", "cheap", cloud=down, cheap=down)
    routed = await router.complete("full_song", REQ)
    assert routed.model.id == "qwen3:4b"
    assert routed.completion.text == "ollama:qwen3:4b"
    assert providers["cloud"].calls == ["big", "mid", "small"]
    assert len(events) == 4 and isinstance(events[0], ModelFallback)
    assert events[-1].next == ModelRef("ollama", "qwen3:4b")  # type: ignore[attr-defined]
    assert routed.cost == 0


async def test_cost_and_no_fallback_mode() -> None:
    router, _, _ = setup("cloud", cloud=LLMRateLimited("429"))
    with pytest.raises(LLMRateLimited):
        await router.complete("full_song", REQ, allow_fallback=False)
    ok, _, _ = setup("cloud")
    routed = await ok.complete("full_song", REQ)
    assert routed.cost == pytest.approx((1000 * 5 + 2000 * 25) / 1_000_000)


async def test_non_retryable_error_stops_immediately() -> None:
    router, providers, _ = setup("cloud", cloud=LLMOutputError("JSON hỏng"))
    with pytest.raises(LLMOutputError):
        await router.complete("full_song", REQ)
    assert providers["ollama"].calls == []


async def test_all_fail_raises_last_error() -> None:
    router, _, _ = setup(ollama=LLMBadRequest("model chưa pull"))
    with pytest.raises(LLMBadRequest, match="pull"):
        await router.complete("line", REQ)


async def test_stream_falls_back_only_before_first_text() -> None:
    router, _, _ = setup("cloud", cloud=LLMUnavailable("down"))
    out = [(m.id, e) async for m, e in router.stream("chat", REQ)]
    assert out[0] == ("qwen3:4b", TextDelta("ollama "))
    assert isinstance(out[-1][1], StreamEnd)

    mid_stream, providers, _ = setup(
        "cloud", cloud=LLMUnavailable("đứt giữa chừng"), after_text=True
    )
    with pytest.raises(LLMUnavailable):
        _ = [e async for e in mid_stream.stream("chat", REQ)]
    assert providers["ollama"].calls == []


def test_complete_endpoint() -> None:
    secrets = MemorySecretStore()
    secrets.set("cloud", "sk-0123456789")
    kernel = Kernel([SecretsModule(store=secrets), LLMModule(REGISTRY)])
    kernel.container.resolve(LLMProviders).update(
        {n: FakeProvider(n) for n in ("cloud", "cheap", "ollama")}
    )
    with TestClient(create_app(kernel=kernel)) as client:
        body = {"task": "full_song", "messages": [{"role": "user", "content": "viết bài"}]}
        response = client.post("/api/v1/llm/complete", json=body)
        assert response.status_code == 200
        out = response.json()
        assert (out["provider"], out["model"], out["output_tokens"]) == ("cloud", "big", 2000)
        assert out["cost_usd"] == pytest.approx(0.055)
        pinned = client.post(
            "/api/v1/llm/complete", json={**body, "model": {"provider": "cloud", "id": "nope"}}
        )
        assert pinned.status_code == 503
        assert client.post("/api/v1/llm/complete", json={**body, "task": "spam"}).status_code == 422


def parse_sse(text: str) -> list[tuple[str, dict[str, object]]]:
    import json

    out = []
    for block in text.strip().split("\n\n"):
        lines = dict(line.split(": ", 1) for line in block.splitlines())
        out.append((lines["event"], json.loads(lines["data"])))
    return out


def test_stream_endpoint_reports_model_switch_and_usage() -> None:
    secrets = MemorySecretStore()
    secrets.set("cloud", "sk-0123456789")
    kernel = Kernel([SecretsModule(store=secrets), LLMModule(REGISTRY)])
    kernel.container.resolve(LLMProviders).update(
        {
            "cloud": FakeProvider("cloud", fail=LLMUnavailable("down")),
            "cheap": FakeProvider("cheap"),
            "ollama": FakeProvider("ollama"),
        }
    )
    with TestClient(create_app(kernel=kernel)) as client:
        body = {"task": "chat", "messages": [{"role": "user", "content": "chào"}]}
        response = client.post("/api/v1/llm/stream", json=body)
        assert response.headers["content-type"].startswith("text/event-stream")
        events = parse_sse(response.text)
        assert events[0] == ("model", {"provider": "ollama", "model": "qwen3:4b"})
        assert events[1] == ("delta", {"text": "ollama "})
        assert events[-1][0] == "end" and events[-1][1]["cost_usd"] == 0

        failing = client.post("/api/v1/llm/stream", json={**body, "allow_fallback": False})
        assert parse_sse(failing.text)[-1] == ("error", {"message": "down"})
        ghost = client.post(
            "/api/v1/llm/stream", json={**body, "model": {"provider": "x", "id": "y"}}
        )
        assert ghost.status_code == 503
