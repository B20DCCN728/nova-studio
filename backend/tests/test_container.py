from abc import ABC, abstractmethod

import pytest

from app.core import Container, ContainerError


class Greeter(ABC):
    @abstractmethod
    def greet(self) -> str: ...


class Vietnamese(Greeter):
    def greet(self) -> str:
        return "xin chào"


def test_resolve_by_port_returns_adapter_singleton() -> None:
    c = Container()
    calls: list[int] = []

    def make(_: Container) -> Greeter:
        calls.append(1)
        return Vietnamese()

    c.register(Greeter, make)
    assert c.resolve(Greeter).greet() == "xin chào"
    assert c.resolve(Greeter) is c.resolve(Greeter)
    assert calls == [1]  # khởi tạo lười, đúng một lần


def test_missing_and_duplicate_registration() -> None:
    c = Container()
    with pytest.raises(ContainerError, match="Chưa đăng ký"):
        c.resolve(Greeter)
    c.register_instance(Greeter, Vietnamese())
    with pytest.raises(ContainerError, match="đã được đăng ký"):
        c.register(Greeter, lambda _: Vietnamese())


class A: ...


class B: ...


def test_cycle_is_reported_with_chain() -> None:
    c = Container()
    c.register(A, lambda k: (k.resolve(B), A())[1])
    c.register(B, lambda k: (k.resolve(A), B())[1])
    with pytest.raises(ContainerError, match="Phụ thuộc vòng: A -> B -> A"):
        c.resolve(A)
