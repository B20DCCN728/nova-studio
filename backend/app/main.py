from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import health
from app.config import Settings, get_settings
from app.core import Kernel


def create_app(settings: Settings | None = None, kernel: Kernel | None = None) -> FastAPI:
    settings = settings or get_settings()
    kernel = kernel or Kernel.from_paths(settings.modules)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        await kernel.start()
        try:
            yield
        finally:
            await kernel.stop()

    app = FastAPI(title="Nova Studio API", version="0.1.0", lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["*"],
        allow_headers=["Content-Type"],
    )
    app.state.kernel = kernel
    app.include_router(health.router)
    for module in kernel.modules:
        for router in module.routers():
            app.include_router(router)
    return app


app = create_app()
