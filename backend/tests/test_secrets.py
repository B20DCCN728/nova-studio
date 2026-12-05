import logging
from collections.abc import Iterator
from pathlib import Path

import keyring
import pytest
from fastapi.testclient import TestClient
from keyring.backend import KeyringBackend
from keyring.backends import fail

from app.adapters.secrets import (
    ChainedSecretStore,
    EnvSecretStore,
    KeyringSecretStore,
    MemorySecretStore,
)
from app.core import Kernel
from app.main import create_app
from app.modules.secrets import SecretsModule
from app.modules.system import SystemModule
from app.ports.secrets import SecretStore, SecretStoreUnavailable

KEY = "sk-test-0123456789-SECRET"


def client_with(store: SecretStore) -> TestClient:
    kernel = Kernel([SystemModule(), SecretsModule(store=store)])
    return TestClient(create_app(kernel=kernel))


def test_put_then_list_shows_configured_but_never_the_value(
    caplog: pytest.LogCaptureFixture,
) -> None:
    caplog.set_level(logging.DEBUG)
    with client_with(MemorySecretStore()) as client:
        before = client.get("/api/v1/secrets").json()
        assert all(not s["configured"] for s in before)
        assert client.put("/api/v1/secrets/anthropic", json={"value": KEY}).status_code == 204
        response = client.get("/api/v1/secrets")
        assert KEY not in response.text
        anthropic = next(s for s in response.json() if s["provider"] == "anthropic")
        assert anthropic == {"provider": "anthropic", "configured": True, "source": "memory"}
        assert client.delete("/api/v1/secrets/anthropic").status_code == 204
        assert not next(
            s for s in client.get("/api/v1/secrets").json() if s["provider"] == "anthropic"
        )["configured"]
    assert KEY not in caplog.text


@pytest.mark.parametrize(
    ("provider", "body"),
    [("unknown", {"value": KEY}), ("openai", {"value": "short"}), ("openai", {})],
)
def test_invalid_requests_are_422(provider: str, body: dict[str, str]) -> None:
    with client_with(MemorySecretStore()) as client:
        response = client.put(f"/api/v1/secrets/{provider}", json=body)
        assert response.status_code == 422
        assert KEY not in response.text


def test_validation_error_does_not_echo_secret() -> None:
    too_long = "x" * 600
    with client_with(MemorySecretStore()) as client:
        response = client.put("/api/v1/secrets/openai", json={"value": too_long})
        assert response.status_code == 422
        assert too_long not in response.text


@pytest.fixture
def no_keychain() -> Iterator[None]:
    previous = keyring.get_keyring()
    keyring.set_keyring(fail.Keyring())  # type: ignore[no-untyped-call]
    yield
    keyring.set_keyring(previous)


class MemoryKeyring(KeyringBackend):
    priority = 1

    def __init__(self) -> None:
        super().__init__()  # type: ignore[no-untyped-call]
        self.data: dict[tuple[str, str], str] = {}

    def get_password(self, service: str, username: str) -> str | None:
        return self.data.get((service, username))

    def set_password(self, service: str, username: str, password: str) -> None:
        self.data[(service, username)] = password

    def delete_password(self, service: str, username: str) -> None:
        if (service, username) not in self.data:
            raise keyring.errors.PasswordDeleteError("không có")
        del self.data[(service, username)]


@pytest.fixture
def memory_keychain() -> Iterator[MemoryKeyring]:
    previous = keyring.get_keyring()
    backend = MemoryKeyring()
    keyring.set_keyring(backend)
    yield backend
    keyring.set_keyring(previous)


def test_keyring_store_round_trip(memory_keychain: MemoryKeyring) -> None:
    store = KeyringSecretStore(service="nova-test")
    store.set("openai", KEY)
    assert store.get("openai") == KEY
    assert memory_keychain.data == {("nova-test", "openai"): KEY}
    store.delete("openai")
    store.delete("openai")  # xoá lần hai không lỗi
    assert store.get("openai") is None


def test_without_keychain_writes_fail_with_503(no_keychain: None) -> None:
    store = KeyringSecretStore()
    assert store.get("openai") is None
    with pytest.raises(SecretStoreUnavailable):
        store.set("openai", KEY)
    with client_with(ChainedSecretStore(store, EnvSecretStore(environ={}, env_file=None))) as c:
        response = c.put("/api/v1/secrets/openai", json={"value": KEY})
        assert response.status_code == 503
        assert ".env" in response.json()["detail"]


def test_env_store_prefers_environment_over_dotenv(tmp_path: Path) -> None:
    env_file = tmp_path / ".env"
    env_file.write_text("NOVA_KEY_OPENAI=from-file\nNOVA_KEY_GEMINI=gem-file\n", encoding="utf-8")
    store = EnvSecretStore(environ={"NOVA_KEY_OPENAI": "from-env"}, env_file=env_file)
    assert store.get("openai") == "from-env"
    assert store.get("gemini") == "gem-file"
    assert store.get("deepseek") is None
    with pytest.raises(SecretStoreUnavailable):
        store.set("openai", KEY)


def test_chained_store_reads_fallback_and_reports_source() -> None:
    primary = MemorySecretStore()
    fallback = EnvSecretStore(environ={"NOVA_KEY_QWEN": "q"}, env_file=None)
    chained = ChainedSecretStore(primary, fallback)
    assert chained.get("qwen") == "q"
    assert chained.source("qwen") == "env"
    chained.set("qwen", "mới")
    assert chained.get("qwen") == "mới"
    assert chained.source("qwen") == "memory"
    assert chained.source("none") is None
