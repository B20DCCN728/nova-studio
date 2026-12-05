"""DI container tối giản: khoá là kiểu (thường là port/interface), giá trị là factory."""

from collections.abc import Callable
from typing import Any, cast


class ContainerError(Exception):
    pass


type Factory[T] = Callable[["Container"], T]


class Container:
    """Đăng ký theo kiểu, khởi tạo lười, mỗi kiểu một thể hiện (singleton trong container).

    Module đăng ký adapter dưới khoá là port, ví dụ `register(LLMProvider, ...)`;
    nơi dùng chỉ biết port nên đổi adapter không phải sửa code nơi dùng.
    """

    def __init__(self) -> None:
        self._factories: dict[type[Any], Factory[Any]] = {}
        self._instances: dict[type[Any], Any] = {}
        self._resolving: list[type[Any]] = []

    def register[T](self, key: type[T], factory: Factory[T]) -> None:
        if key in self._factories or key in self._instances:
            raise ContainerError(f"{key.__name__} đã được đăng ký")
        self._factories[key] = factory

    def register_instance[T](self, key: type[T], instance: T) -> None:
        if key in self._factories or key in self._instances:
            raise ContainerError(f"{key.__name__} đã được đăng ký")
        self._instances[key] = instance

    def has(self, key: type[Any]) -> bool:
        return key in self._instances or key in self._factories

    def resolve[T](self, key: type[T]) -> T:
        if key in self._instances:
            return cast(T, self._instances[key])
        factory = self._factories.get(key)
        if factory is None:
            raise ContainerError(f"Chưa đăng ký {key.__name__}")
        if key in self._resolving:
            chain = " -> ".join(k.__name__ for k in [*self._resolving, key])
            raise ContainerError(f"Phụ thuộc vòng: {chain}")
        self._resolving.append(key)
        try:
            instance = cast(T, factory(self))
        finally:
            self._resolving.pop()
        self._instances[key] = instance
        return instance
