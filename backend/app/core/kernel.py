"""Kernel: nạp module từ cấu hình, sắp thứ tự theo phụ thuộc, quản lý vòng đời."""

import importlib
import logging
from collections.abc import Iterable, Sequence

from app.core.container import Container
from app.core.events import EventBus
from app.core.module import Module

logger = logging.getLogger(__name__)


class KernelError(Exception):
    pass


def load_module(path: str) -> Module:
    """Nạp `package.module:ClassName` và khởi tạo. Lớp phải kế thừa `Module`."""
    module_path, sep, class_name = path.partition(":")
    if not sep or not module_path or not class_name:
        raise KernelError(f"Đường dẫn module không hợp lệ: {path!r} (cần 'gói.mô_đun:Lớp')")
    try:
        cls = getattr(importlib.import_module(module_path), class_name)
    except (ImportError, AttributeError) as error:
        raise KernelError(f"Không nạp được {path!r}: {error}") from error
    if not (isinstance(cls, type) and issubclass(cls, Module)):
        raise KernelError(f"{path!r} không phải lớp con của Module")
    return cls()


def order_modules(modules: Iterable[Module]) -> list[Module]:
    """Sắp xếp topo theo `requires`, giữ thứ tự khai báo khi không ràng buộc."""
    by_name: dict[str, Module] = {}
    for module in modules:
        if module.name in by_name:
            raise KernelError(f"Trùng tên module: {module.name}")
        by_name[module.name] = module
    for module in by_name.values():
        missing = [dep for dep in module.requires if dep not in by_name]
        if missing:
            raise KernelError(f"Module {module.name} thiếu phụ thuộc: {', '.join(missing)}")

    ordered: list[Module] = []
    state: dict[str, str] = {}  # "visiting" | "done"

    def visit(name: str, path: list[str]) -> None:
        if state.get(name) == "done":
            return
        if state.get(name) == "visiting":
            raise KernelError(f"Phụ thuộc vòng giữa module: {' -> '.join([*path, name])}")
        state[name] = "visiting"
        for dep in by_name[name].requires:
            visit(dep, [*path, name])
        state[name] = "done"
        ordered.append(by_name[name])

    for name in by_name:
        visit(name, [])
    return ordered


class Kernel:
    def __init__(self, modules: Sequence[Module]) -> None:
        self.modules = order_modules(modules)
        self.container = Container()
        self.events = EventBus()
        self.container.register_instance(Container, self.container)
        self.container.register_instance(EventBus, self.events)
        self._started: list[Module] = []
        for module in self.modules:
            module.register(self.container)

    @classmethod
    def from_paths(cls, paths: Sequence[str]) -> "Kernel":
        return cls([load_module(path) for path in paths])

    async def start(self) -> None:
        """Khởi động theo thứ tự; nếu một module lỗi, dừng ngược các module đã chạy rồi báo lỗi."""
        for module in self.modules:
            try:
                await module.start(self.container, self.events)
            except Exception as error:
                await self.stop()
                raise KernelError(f"Module {module.name} khởi động lỗi: {error}") from error
            self._started.append(module)

    async def stop(self) -> None:
        """Dừng theo thứ tự ngược; lỗi khi dừng được ghi log, không chặn module khác."""
        while self._started:
            module = self._started.pop()
            try:
                await module.stop()
            except Exception:
                logger.exception("Module %s dừng lỗi", module.name)
