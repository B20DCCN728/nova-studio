from typing import Any

from fastapi import APIRouter, Request

VERSION = "0.3.0"
router = APIRouter(tags=["system"])


def health_payload(request: Request) -> dict[str, Any]:
    """Trạng thái cho giao diện: phiên bản, ffmpeg, agent (có model LLM dùng được không)."""
    from engine.audio_engine.transcode import ffmpeg_path

    payload: dict[str, Any] = {
        "status": "ok",
        "version": VERSION,
        "ffmpeg": bool(ffmpeg_path()),
        "agents": {"enabled": False, "base_url": None, "model": None},
    }
    kernel = getattr(request.app.state, "kernel", None)
    if kernel is not None:
        from app.llm.router import LLMRouter

        if kernel.container.has(LLMRouter):
            from app.studio.routers.agents import provider_status

            payload["agents"] = provider_status(kernel.container.resolve(LLMRouter))
    return payload


@router.get("/health")
def health(request: Request) -> dict[str, Any]:
    return health_payload(request)
