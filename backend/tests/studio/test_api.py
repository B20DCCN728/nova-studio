import pytest

from tests.fakes import FakeProvider


def test_health(client):
    assert client.get("/health").json()["status"] == "ok"
    body = client.get("/api/v1/health").json()
    assert body["agents"]["enabled"] is False


def test_project_crud(client):
    r = client.post(
        "/api/v1/projects",
        json={"name": "Không còn ai ở lại", "key": "F#", "scale": "minor", "bpm": 94},
    )
    assert r.status_code == 201
    pid = r.json()["id"]
    assert client.get(f"/api/v1/projects/{pid}").json()["name"] == "Không còn ai ở lại"
    r = client.patch(
        f"/api/v1/projects/{pid}",
        json={"status": "writing", "lyrics": "[Hook]\nKhông còn ai ở lại"},
    )
    assert r.json()["status"] == "writing"
    assert any(p["id"] == pid for p in client.get("/api/v1/projects").json())
    assert client.delete(f"/api/v1/projects/{pid}").status_code == 204
    assert client.get(f"/api/v1/projects/{pid}").status_code == 404


def test_project_validation(client):
    assert client.post("/api/v1/projects", json={"name": ""}).status_code == 422
    assert client.post("/api/v1/projects", json={"name": "x", "key": "H"}).status_code == 422
    assert client.post("/api/v1/projects", json={"name": "x", "bpm": 1000}).status_code == 422


def test_progression_and_midi(client):
    body = {
        "key": "F#",
        "scale": "minor",
        "degrees": [1, 6, 3, 7],
        "quality": "extended",
        "bpm": 94,
        "bars_per_chord": 1,
    }
    r = client.post("/api/v1/music/progression", json=body)
    assert [c["symbol"] for c in r.json()["chords"]] == ["F#m9", "Dmaj9", "Amaj9", "E9"]
    r = client.post("/api/v1/music/midi", json=body)
    assert r.status_code == 200 and r.headers["content-type"] == "audio/midi"
    assert r.content[:4] == b"MThd"
    assert client.post("/api/v1/music/midi", json={**body, "degrees": [9]}).status_code == 422


def test_motif(client):
    r = client.post("/api/v1/music/motif", json={"key": "A", "scale": "minor", "seed": 5})
    assert r.status_code == 200 and r.json()["notes"]
    r = client.post("/api/v1/music/motif", json={"seed": 5, "format": "midi"})
    assert r.content[:4] == b"MThd"


def test_lyrics(client):
    r = client.post(
        "/api/v1/lyrics/analyze",
        json={"text": "[Hook]\nKhông còn ai ở lại\nMột mình ta với đêm dài"},
    )
    assert r.status_code == 200
    assert r.json()["rhyme_groups"][0]["tail"] == "ai"


def test_audio_analyze_and_download(client, wav_bytes):
    r = client.post("/api/v1/audio/analyze", files={"file": ("test.wav", wav_bytes, "audio/wav")})
    assert r.status_code == 200, r.text
    data = r.json()
    assert data["analysis"]["key"]["label"] == "A major"
    assert data["analysis"]["duration_seconds"] == pytest.approx(4.0, abs=0.01)
    dl = client.get(f"/api/v1/audio/{data['file_id']}")
    assert dl.status_code == 200 and dl.content == wav_bytes


def test_audio_rejects_bad_input(client):
    assert (
        client.post(
            "/api/v1/audio/analyze", files={"file": ("x.exe", b"MZ", "application/octet-stream")}
        ).status_code
        == 415
    )
    assert (
        client.post(
            "/api/v1/audio/analyze", files={"file": ("x.wav", b"not audio", "audio/wav")}
        ).status_code
        == 422
    )
    assert client.get("/api/v1/audio/..%2F..%2Fetc%2Fpasswd").status_code in (400, 404)
    assert client.get("/api/v1/audio/" + "0" * 32 + ".wav").status_code == 404


def test_vocal_pitch(client, vocal_wav_bytes):
    r = client.post(
        "/api/v1/vocal/track-pitch", files={"file": ("v.wav", vocal_wav_bytes, "audio/wav")}
    )
    assert r.status_code == 200, r.text
    assert r.json()["pitch"]["median_note"] == "A4"


def test_agents_disabled(client):
    r = client.get("/api/v1/agents").json()
    assert r["provider"]["enabled"] is False
    assert {a["id"] for a in r["agents"]} == {
        "songwriter",
        "music_theorist",
        "producer",
        "vocal_coach",
        "mixing_engineer",
        "quality_checker",
    }
    assert client.post("/api/v1/agents/songwriter/run", json={"prompt": "hi"}).status_code == 503
    assert client.post("/api/v1/agents/nope/run", json={"prompt": "hi"}).status_code == 404


def test_agent_runs_through_llm_router(client, app_kernel):
    from app.adapters.secrets import MemorySecretStore  # noqa: F401
    from app.modules.llm import LLMProviders
    from app.ports.secrets import SecretStore

    fake = FakeProvider("anthropic")
    app_kernel.container.resolve(LLMProviders)["anthropic"] = fake
    store = app_kernel.container.resolve(SecretStore)
    store.set("anthropic", "sk-ant-0123456789")
    try:
        assert client.get("/api/v1/agents").json()["provider"]["enabled"] is True
        pid = client.post("/api/v1/projects", json={"name": "Đêm", "bpm": 90}).json()["id"]
        r = client.post(
            "/api/v1/agents/producer/run", json={"prompt": "gợi ý beat", "project_id": pid}
        )
        assert r.status_code == 200, r.text
        out = r.json()
        assert out["model"] == "anthropic/claude-haiku-5-5"
        assert out["content"] == "anthropic:claude-haiku-5-5"
        assert out["usage"]["completion_tokens"] == 2000
        assert (
            client.post(
                "/api/v1/agents/producer/run", json={"prompt": "x", "project_id": 99999}
            ).status_code
            == 404
        )
    finally:
        store.delete("anthropic")
