import io
import os

import numpy as np
import pytest

# Registry không có model local và chưa có khoá → agent ở trạng thái tắt, test không gọi mạng.
NO_LOCAL_REGISTRY = """
providers:
  anthropic: {kind: anthropic}
models:
  - {id: claude-haiku-5-5, provider: anthropic, label: Haiku, tier: fast, capabilities: [stream]}
"""


@pytest.fixture(scope="session")
def app_kernel(tmp_path_factory):
    tmp = tmp_path_factory.mktemp("studio")
    os.environ["NOVA_DATABASE_URL"] = f"sqlite:///{(tmp / 'test.db').as_posix()}"
    os.environ["NOVA_STORAGE_DIR"] = str(tmp / "storage")
    from app.adapters.secrets import MemorySecretStore
    from app.core import Kernel
    from app.llm.registry import ModelRegistry
    from app.modules.llm import LLMModule
    from app.modules.secrets import SecretsModule
    from app.modules.studio import StudioModule
    from app.studio.config import get_settings

    get_settings.cache_clear()
    registry = ModelRegistry.from_yaml(NO_LOCAL_REGISTRY, env={})
    return Kernel([SecretsModule(store=MemorySecretStore()), LLMModule(registry), StudioModule()])


@pytest.fixture(scope="session")
def client(app_kernel):
    from fastapi.testclient import TestClient

    from app.main import create_app

    with TestClient(create_app(kernel=app_kernel)) as c:
        yield c


def make_wav(seconds=4.0, sr=22050, freqs=(220.0, 277.18, 329.63), click_every=0.5) -> bytes:
    import soundfile as sf

    t = np.arange(int(seconds * sr)) / sr
    y = sum(0.2 * np.sin(2 * np.pi * f * t) for f in freqs)
    if click_every:
        for k in np.arange(0, seconds, click_every):
            i = int(k * sr)
            n = min(400, len(y) - i)
            y[i : i + n] += 0.6 * np.exp(-np.arange(n) / 50)
    buf = io.BytesIO()
    sf.write(buf, (y / max(1.0, np.abs(y).max())).astype(np.float32), sr, format="WAV")
    return buf.getvalue()


@pytest.fixture
def wav_bytes():
    return make_wav()


@pytest.fixture
def vocal_wav_bytes():
    return make_wav(seconds=2.0, freqs=(440.0,), click_every=0)
