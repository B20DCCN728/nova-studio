"""Tiện ích HTTP dùng chung cho các adapter LLM: ánh xạ lỗi, đọc SSE."""

import json
from collections.abc import AsyncIterator
from typing import Any

import httpx

from app.ports.llm import LLMAuthError, LLMBadRequest, LLMError, LLMRateLimited, LLMUnavailable


def _message(response: httpx.Response) -> str:
    try:
        body = response.json()
    except ValueError:
        return response.text[:300] or response.reason_phrase
    error = body.get("error", body) if isinstance(body, dict) else body
    if isinstance(error, dict):
        return str(error.get("message") or error)[:300]
    return str(error)[:300]


async def raise_for_status(response: httpx.Response, provider: str) -> None:
    if response.is_success:
        return
    await response.aread()
    detail = f"{provider}: HTTP {response.status_code} — {_message(response)}"
    code = response.status_code
    if code in (401, 403):
        raise LLMAuthError(detail)
    if code == 429:
        raise LLMRateLimited(detail)
    if code >= 500:
        raise LLMUnavailable(detail)
    if 400 <= code < 500:
        raise LLMBadRequest(detail)
    raise LLMError(detail)


def transport_error(error: httpx.HTTPError, provider: str) -> LLMError:
    if isinstance(error, httpx.TimeoutException):
        return LLMUnavailable(f"{provider}: hết thời gian chờ")
    return LLMUnavailable(f"{provider}: không kết nối được ({type(error).__name__})")


async def sse_events(response: httpx.Response) -> AsyncIterator[dict[str, Any]]:
    """Đọc luồng Server-Sent Events, trả từng payload JSON của dòng `data:`."""
    async for line in response.aiter_lines():
        if not line.startswith("data:"):
            continue
        payload = line[5:].strip()
        if not payload or payload == "[DONE]":
            continue
        try:
            event = json.loads(payload)
        except json.JSONDecodeError:
            continue
        if isinstance(event, dict):
            yield event
