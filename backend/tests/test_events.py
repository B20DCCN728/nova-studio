from dataclasses import dataclass

from app.core import Event, EventBus


@dataclass(frozen=True)
class SongEvent(Event):
    title: str


@dataclass(frozen=True)
class SongCreated(SongEvent):
    pass


async def test_handler_for_base_class_receives_subclass_events() -> None:
    bus = EventBus()
    seen: list[str] = []

    async def on_any(event: SongEvent) -> None:
        seen.append(f"any:{event.title}")

    async def on_created(event: SongCreated) -> None:
        seen.append(f"created:{event.title}")

    bus.subscribe(SongEvent, on_any)
    bus.subscribe(SongCreated, on_created)
    assert await bus.publish(SongCreated("Mưa")) == 2
    assert sorted(seen) == ["any:Mưa", "created:Mưa"]


async def test_failing_handler_does_not_block_others() -> None:
    bus = EventBus()
    seen: list[str] = []

    async def broken(_: SongCreated) -> None:
        raise RuntimeError("hỏng")

    async def ok(event: SongCreated) -> None:
        seen.append(event.title)

    bus.subscribe(SongCreated, broken)
    bus.subscribe(SongCreated, ok)
    assert await bus.publish(SongCreated("Nắng")) == 1
    assert seen == ["Nắng"]


async def test_unsubscribe() -> None:
    bus = EventBus()
    seen: list[str] = []

    async def handler(event: SongCreated) -> None:
        seen.append(event.title)

    unsubscribe = bus.subscribe(SongCreated, handler)
    unsubscribe()
    assert await bus.publish(SongCreated("x")) == 0
    assert seen == []
