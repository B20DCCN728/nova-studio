"""Event bus bất đồng bộ để module giao tiếp mà không phụ thuộc trực tiếp vào nhau."""

import logging
from collections import defaultdict
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Any

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class Event:
    """Lớp gốc của mọi sự kiện. Kế thừa để tạo sự kiện cụ thể (dataclass bất biến)."""


type Handler[E: Event] = Callable[[E], Awaitable[None]]


class EventBus:
    """Handler đăng ký cho một lớp sự kiện cũng nhận sự kiện của lớp con.

    Handler lỗi được ghi log và không chặn handler khác: một module hỏng không kéo sập cả hệ.
    """

    def __init__(self) -> None:
        self._handlers: defaultdict[type[Event], list[Handler[Any]]] = defaultdict(list)

    def subscribe[E: Event](self, event_type: type[E], handler: Handler[E]) -> Callable[[], None]:
        self._handlers[event_type].append(handler)

        def unsubscribe() -> None:
            self._handlers[event_type].remove(handler)

        return unsubscribe

    async def publish(self, event: Event) -> int:
        """Gửi sự kiện; trả số handler chạy thành công."""
        delivered = 0
        for cls in type(event).__mro__:
            for handler in list(self._handlers.get(cls, ())):
                try:
                    await handler(event)
                    delivered += 1
                except Exception:
                    logger.exception("Handler %r lỗi khi xử lý %s", handler, type(event).__name__)
        return delivered
