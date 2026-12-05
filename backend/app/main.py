from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, status
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api import health
from app.config import Settings, get_settings
from app.core import Kernel

API_PREFIX = "/api/v1"


def create_app(settings: Settings | None = None, kernel: Kernel | None = None) -> FastAPI:
    settings = settings or get_settings()
    kernel = kernel or Kernel.from_paths(settings.modules)
    if not kernel.container.has(Settings):
        kernel.container.register_instance(Settings, settings)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        await kernel.start()
        try:
            yield
        finally:
            await kernel.stop()

    app = FastAPI(title="Nova Studio API", version=health.VERSION, lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["*"],
        allow_headers=["Content-Type"],
        allow_credentials=False,
    )
    app.state.kernel = kernel

    @app.exception_handler(RequestValidationError)
    async def validation_error(_: Request, error: RequestValidationError) -> JSONResponse:
        # Mặc định FastAPI trả lại `input` của người dùng: với API key là rò rỉ bí mật.
        details = [
            {k: v for k, v in item.items() if k not in ("input", "ctx", "url")}
            for item in error.errors()
        ]
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            content={"detail": jsonable_encoder(details)},
        )

    # /health ở gốc cho kiểm tra sống; mọi API nằm dưới /api/v1 (frontend proxy một tiền tố).
    app.include_router(health.router)
    app.include_router(health.router, prefix=API_PREFIX)
    for module in kernel.modules:
        for router in module.routers():
            app.include_router(router, prefix=API_PREFIX)
    return app


app = create_app()
