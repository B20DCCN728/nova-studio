"""Port LLM: một giao diện cho mọi model (local và API).

Module chỉ làm việc với các kiểu ở đây; adapter (OpenAI-compatible, Claude, Gemini…)
chuyển chúng sang giao thức riêng của từng nhà cung cấp.
"""

import json
import re
from abc import ABC, abstractmethod
from collections.abc import AsyncIterator
from dataclasses import dataclass, field
from typing import Any, Literal

import jsonschema

Role = Literal["system", "user", "assistant"]


@dataclass(frozen=True)
class Message:
    role: Role
    content: str


@dataclass(frozen=True)
class ToolSpec:
    name: str
    description: str
    input_schema: dict[str, Any]


@dataclass(frozen=True)
class ToolCall:
    id: str
    name: str
    arguments: dict[str, Any]


@dataclass(frozen=True)
class CompletionRequest:
    model: str
    messages: tuple[Message, ...]
    max_tokens: int = 1024
    temperature: float | None = None
    # Yêu cầu output là JSON đúng schema; kết quả đã kiểm tra nằm ở Completion.data.
    json_schema: dict[str, Any] | None = None
    tools: tuple[ToolSpec, ...] = ()


@dataclass(frozen=True)
class Usage:
    input_tokens: int = 0
    output_tokens: int = 0


@dataclass(frozen=True)
class TextDelta:
    text: str


@dataclass(frozen=True)
class StreamEnd:
    usage: Usage
    stop_reason: str | None = None


StreamEvent = TextDelta | StreamEnd


@dataclass(frozen=True)
class Completion:
    text: str
    usage: Usage
    stop_reason: str | None = None
    tool_calls: tuple[ToolCall, ...] = ()
    data: Any = field(default=None)


class LLMError(Exception):
    """Lỗi chung khi gọi model."""


class LLMAuthError(LLMError):
    """Thiếu hoặc sai API key."""


class LLMRateLimited(LLMError):
    """Bị giới hạn tần suất / hết hạn mức."""


class LLMUnavailable(LLMError):
    """Không kết nối được, hết thời gian chờ, hoặc lỗi phía máy chủ (5xx)."""


class LLMBadRequest(LLMError):
    """Yêu cầu không hợp lệ (sai model, tham số…)."""


class LLMOutputError(LLMError):
    """Model trả output không đúng định dạng yêu cầu."""


class LLMProvider(ABC):
    name: str

    @abstractmethod
    def stream(self, request: CompletionRequest) -> AsyncIterator[StreamEvent]:
        """Trả từng đoạn chữ, kết thúc bằng đúng một StreamEnd."""

    @abstractmethod
    async def complete(self, request: CompletionRequest) -> Completion: ...

    async def list_models(self) -> list[str]:
        return []


_FENCE = re.compile(r"^\s*```(?:json)?\s*(.*?)\s*```\s*$", re.DOTALL)


def schema_instruction(schema: dict[str, Any]) -> str:
    """Chỉ dẫn cho model không hỗ trợ structured output gốc."""
    return (
        "Chỉ trả lời bằng một đối tượng JSON hợp lệ, không thêm chữ nào khác, "
        f"theo JSON Schema sau:\n{json.dumps(schema, ensure_ascii=False)}"
    )


def parse_structured(text: str, schema: dict[str, Any]) -> Any:
    """Đọc JSON (chấp nhận khối ```json```) và kiểm tra theo schema."""
    match = _FENCE.match(text)
    raw = match.group(1) if match else text.strip()
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as error:
        raise LLMOutputError(f"Output không phải JSON: {error.msg}") from error
    try:
        jsonschema.validate(data, schema)
    except jsonschema.ValidationError as error:
        raise LLMOutputError(f"Output sai schema: {error.message}") from error
    return data
