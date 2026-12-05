from typing import ClassVar

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.core import Container, EventBus, Kernel, KernelError, Module
from app.core.kernel import load_module
from app.main import create_app


def make_module(
    name: str,
    requires: tuple[str, ...] = (),
    log: list[str] | None = None,
    fail_start: bool = False,
) -> Module:
    journal = log if log is not None else []

    class M(Module):
        pass

    M.name = name
    M.requires = requires

    async def start(self: Module, container: Container, events: EventBus) -> None:
        if fail_start:
            raise RuntimeError("bùm")
        journal.append(f"start:{self.name}")

    async def stop(self: Module) -> None:
        journal.append(f"stop:{self.name}")

    M.start = start  # type: ignore[method-assign]
    M.stop = stop  # type: ignore[method-assign]
    return M()


def test_orders_by_dependencies_keeping_declared_order() -> None:
    kernel = Kernel(
        [
            make_module("lyrics", ("llm",)),
            make_module("ui"),
            make_module("llm", ("core",)),
            make_module("core"),
        ]
    )
    assert [m.name for m in kernel.modules] == ["core", "llm", "lyrics", "ui"]


def test_missing_dependency_and_duplicate_and_cycle() -> None:
    with pytest.raises(KernelError, match="thiếu phụ thuộc: llm"):
        Kernel([make_module("lyrics", ("llm",))])
    with pytest.raises(KernelError, match="Trùng tên"):
        Kernel([make_module("a"), make_module("a")])
    with pytest.raises(KernelError, match="Phụ thuộc vòng"):
        Kernel([make_module("a", ("b",)), make_module("b", ("a",))])


async def test_start_in_order_and_stop_in_reverse() -> None:
    log: list[str] = []
    kernel = Kernel([make_module("b", ("a",), log), make_module("a", (), log)])
    await kernel.start()
    await kernel.stop()
    assert log == ["start:a", "start:b", "stop:b", "stop:a"]


async def test_failed_start_rolls_back_started_modules() -> None:
    log: list[str] = []
    kernel = Kernel(
        [
            make_module("a", (), log),
            make_module("b", ("a",), log, fail_start=True),
            make_module("c", ("b",), log),
        ]
    )
    with pytest.raises(KernelError, match="Module b khởi động lỗi"):
        await kernel.start()
    assert log == ["start:a", "stop:a"]


def test_kernel_exposes_container_and_bus() -> None:
    kernel = Kernel([])
    assert kernel.container.resolve(EventBus) is kernel.events
    assert kernel.container.resolve(Container) is kernel.container


class _NotAModule:
    name: ClassVar[str] = "x"


@pytest.mark.parametrize(
    ("path", "message"),
    [
        ("không-có-dấu-hai-chấm", "không hợp lệ"),
        ("app.khong_ton_tai:X", "Không nạp được"),
        ("app.modules.system:KhongCo", "Không nạp được"),
        ("tests.test_kernel:_NotAModule", "không phải lớp con"),
    ],
)
def test_load_module_errors(path: str, message: str) -> None:
    with pytest.raises(KernelError, match=message):
        load_module(path)


def test_app_lists_modules_from_settings() -> None:
    app = create_app(Settings(modules=["app.modules.system:SystemModule"]))
    with TestClient(app) as client:
        assert client.get("/api/v1/system/modules").json() == [{"name": "system", "requires": []}]
