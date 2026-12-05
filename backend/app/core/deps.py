"""Cầu nối DI container với dependency của FastAPI."""

from typing import Any

from fastapi import Depends, Request


def inject[T](port: type[T]) -> Any:
    """Dùng: `store: Annotated[SecretStore, inject(SecretStore)]`."""

    def dependency(request: Request) -> T:
        container = request.app.state.kernel.container
        instance: T = container.resolve(port)
        return instance

    return Depends(dependency)
