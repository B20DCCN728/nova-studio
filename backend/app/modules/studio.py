"""Module studio: dự án, track (phân tích, Opus/AAC/HLS), ảnh, hợp âm/MIDI, pitch, lời, agent."""

from fastapi import APIRouter

from app.core import Container, EventBus, Module
from app.studio.config import get_settings
from app.studio.db import init_engine
from app.studio.routers import agents, audio, images, lyrics, music, projects, tracks, vocal


class StudioModule(Module):
    name = "studio"
    requires = ("llm",)

    async def start(self, container: Container, events: EventBus) -> None:
        settings = get_settings()
        settings.uploads_path.mkdir(parents=True, exist_ok=True)
        (settings.storage_path / "exports").mkdir(parents=True, exist_ok=True)
        (settings.storage_path / "media").mkdir(parents=True, exist_ok=True)
        init_engine()

    def routers(self) -> list[APIRouter]:
        return [
            r.router for r in (projects, tracks, images, audio, music, vocal, lyrics, agents)
        ]
