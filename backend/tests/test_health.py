from fastapi.testclient import TestClient

from app.main import create_app


def test_health_ok_at_root_and_api_prefix() -> None:
    client = TestClient(create_app())
    for path in ("/health", "/api/v1/health"):
        body = client.get(path).json()
        assert body["status"] == "ok"
        assert {"version", "ffmpeg", "agents"} <= body.keys()
