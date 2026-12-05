from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.adapters.llm.claude import ClaudeProvider
from app.adapters.llm.openai_compat import OpenAICompatibleProvider
from app.adapters.secrets import MemorySecretStore
from app.config import Settings
from app.core import Kernel
from app.llm.registry import ModelRegistry, OpenAICompatProviderSpec, build_provider
from app.main import create_app
from app.modules.llm import LLMModule
from app.modules.secrets import SecretsModule

SHIPPED = Settings().models_file
MINI = """
providers:
  anthropic: {kind: anthropic}
  local: {kind: openai_compat, base_url: "${TEST_URL:-http://127.0.0.1:9}/v1", local: true}
models:
  - {id: claude-haiku-5-5, provider: anthropic, label: Haiku, tier: fast,
     capabilities: [stream, json_schema], price: {input: 0.1, output: 0.5}}
  - {id: "qwen3:4b", provider: local, label: Qwen local}
"""


def test_shipped_registry_is_valid_and_complete() -> None:
    registry = ModelRegistry.load(SHIPPED)
    used = {m.provider for m in registry.models}
    assert used == set(registry.providers), "mọi nhà cung cấp đều có ít nhất một model"
    assert {"anthropic", "openai", "gemini", "deepseek", "qwen", "ollama"} <= used
    for model in registry.models:
        if model.provider == "anthropic":
            assert model.price is not None and model.context_window
    assert any(registry.providers[m.provider].local for m in registry.models)


def test_env_expansion_default_override_and_missing() -> None:
    def local_url(env: dict[str, str]) -> str:
        spec = ModelRegistry.from_yaml(MINI, env=env).providers["local"]
        assert isinstance(spec, OpenAICompatProviderSpec)
        return spec.base_url

    assert local_url({}) == "http://127.0.0.1:9/v1"
    assert local_url({"TEST_URL": "http://gpu-box:11434"}) == "http://gpu-box:11434/v1"
    with pytest.raises(ValueError, match="NO_DEFAULT"):
        ModelRegistry.from_yaml(
            "providers: {x: {kind: openai_compat, base_url: '${NO_DEFAULT}'}}\nmodels: []", env={}
        )


@pytest.mark.parametrize(
    ("yaml_text", "message"),
    [
        ("providers: {}\nmodels: [{id: m, provider: ghost, label: M}]", "ghost"),
        (
            "providers: {a: {kind: anthropic}}\n"
            "models: [{id: m, provider: a, label: M}, {id: m, provider: a, label: N}]",
            "hai lần",
        ),
        ("providers: {a: {kind: anthropic, typo: 1}}\nmodels: []", "typo"),
        ("providers: {a: {kind: grpc}}\nmodels: []", "kind"),
        (
            "providers: {a: {kind: anthropic}}\n"
            "models: [{id: m, provider: a, label: M, capabilities: [telepathy]}]",
            "telepathy",
        ),
    ],
)
def test_invalid_registry_is_rejected(yaml_text: str, message: str) -> None:
    with pytest.raises(ValidationError, match=message):
        ModelRegistry.from_yaml(yaml_text, env={})


def test_cost_and_lookup() -> None:
    registry = ModelRegistry.from_yaml(MINI, env={})
    haiku = registry.get("anthropic", "claude-haiku-5-5")
    assert haiku is not None
    assert haiku.cost(1_000_000, 2_000_000) == pytest.approx(1.1)
    assert registry.get("local", "qwen3:4b").cost(10, 10) is None  # type: ignore[union-attr]
    assert registry.get("anthropic", "nope") is None


def test_build_provider_picks_adapter_by_kind() -> None:
    registry = ModelRegistry.from_yaml(MINI, env={})
    secrets = MemorySecretStore()
    assert isinstance(
        build_provider("anthropic", registry.providers["anthropic"], secrets), ClaudeProvider
    )
    local = build_provider("local", registry.providers["local"], secrets)
    assert isinstance(local, OpenAICompatibleProvider) and local.name == "local"


def client_for(store: MemorySecretStore) -> TestClient:
    registry = ModelRegistry.from_yaml(MINI, env={})
    return TestClient(create_app(kernel=Kernel([SecretsModule(store=store), LLMModule(registry)])))


def test_models_endpoint_reports_availability() -> None:
    store = MemorySecretStore()
    with client_for(store) as client:
        models = {m["id"]: m for m in client.get("/api/v1/llm/models").json()}
        assert models["qwen3:4b"]["available"] and models["qwen3:4b"]["local"]
        assert not models["claude-haiku-5-5"]["available"]
        assert models["claude-haiku-5-5"]["price_output"] == 0.5
        store.set("anthropic", "sk-ant-0123456789")
        assert client.get("/api/v1/llm/models").json()[0]["available"]


def test_discover_models_errors() -> None:
    with client_for(MemorySecretStore()) as client:
        assert client.get("/api/v1/llm/providers/ghost/models").status_code == 404
        response = client.get("/api/v1/llm/providers/local/models")  # cổng 9 không có gì lắng nghe
        assert response.status_code == 502


def test_default_app_loads_shipped_registry(tmp_path: Path) -> None:
    from app.main import app

    with TestClient(app) as client:
        assert len(client.get("/api/v1/llm/models").json()) == len(
            ModelRegistry.load(SHIPPED).models
        )
