"""Module hệ thống: liệt kê module đang chạy (phục vụ trang cài đặt và chẩn đoán)."""

from fastapi import APIRouter, Request
from pydantic import BaseModel

from app.core import Module


class ModuleInfo(BaseModel):
    name: str
    requires: list[str]


class SystemModule(Module):
    name = "system"

    def routers(self) -> list[APIRouter]:
        router = APIRouter(prefix="/system", tags=["system"])

        @router.get("/modules")
        def list_modules(request: Request) -> list[ModuleInfo]:
            return [
                ModuleInfo(name=m.name, requires=list(m.requires))
                for m in request.app.state.kernel.modules
            ]

        return [router]
