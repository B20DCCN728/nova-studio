"""Model registry: danh sách nhà cung cấp và model khai báo trong YAML.

Thêm nhà cung cấp tương thích OpenAI hoặc model mới chỉ cần sửa file YAML, không sửa code.
Chuỗi `${TÊN_BIẾN:-mặc_định}` trong YAML được thay bằng biến môi trường.
"""

import os
import re
from pathlib import Path
from typing import Annotated, Any, Literal

import yaml
from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.adapters.llm.claude import ClaudeProvider
from app.adapters.llm.openai_compat import OpenAICompatConfig, OpenAICompatibleProvider
from app.ports.llm import LLMProvider
from app.ports.secrets import SecretStore

Capability = Literal["stream", "tools", "json_schema", "reasoning", "vision", "vietnamese"]
Tier = Literal["fast", "balanced", "strong"]


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


class AnthropicProviderSpec(_Strict):
    kind: Literal["anthropic"]
    api_key: str = "anthropic"
    local: bool = False


class OpenAICompatProviderSpec(_Strict):
    kind: Literal["openai_compat"]
    base_url: str
    api_key: str | None = None
    local: bool = False
    structured_output: Literal["json_schema", "json_object", "prompt"] = "json_schema"
    stream_usage: bool = True
    max_tokens_field: Literal["max_tokens", "max_completion_tokens"] = "max_tokens"
    timeout_seconds: float = 120.0
    extra_body: dict[str, Any] = Field(default_factory=dict)


ProviderSpec = Annotated[
    AnthropicProviderSpec | OpenAICompatProviderSpec, Field(discriminator="kind")
]


class Price(_Strict):
    """USD cho 1 triệu token."""

    input: float = Field(ge=0)
    output: float = Field(ge=0)


class ModelSpec(_Strict):
    id: str = Field(min_length=1)
    provider: str
    label: str
    tier: Tier = "balanced"
    capabilities: frozenset[Capability] = frozenset({"stream"})
    context_window: int | None = Field(default=None, gt=0)
    price: Price | None = None

    def cost(self, input_tokens: int, output_tokens: int) -> float | None:
        if self.price is None:
            return None
        return (input_tokens * self.price.input + output_tokens * self.price.output) / 1_000_000


class ModelRegistry(_Strict):
    providers: dict[str, ProviderSpec]
    models: tuple[ModelSpec, ...]

    @model_validator(mode="after")
    def _check_refs(self) -> "ModelRegistry":
        seen: set[tuple[str, str]] = set()
        for model in self.models:
            if model.provider not in self.providers:
                raise ValueError(
                    f"Model '{model.id}' trỏ tới nhà cung cấp không tồn tại '{model.provider}'"
                )
            key = (model.provider, model.id)
            if key in seen:
                raise ValueError(f"Model '{model.id}' của '{model.provider}' bị khai báo hai lần")
            seen.add(key)
        return self

    def get(self, provider: str, model_id: str) -> ModelSpec | None:
        return next((m for m in self.models if m.provider == provider and m.id == model_id), None)

    @classmethod
    def from_yaml(cls, text: str, env: dict[str, str] | None = None) -> "ModelRegistry":
        data = yaml.safe_load(_expand_env(text, os.environ if env is None else env))
        return cls.model_validate(data)

    @classmethod
    def load(cls, path: Path) -> "ModelRegistry":
        return cls.from_yaml(path.read_text(encoding="utf-8"))


_ENV = re.compile(r"\$\{([A-Z0-9_]+)(?::-([^}]*))?\}")


def _expand_env(text: str, env: Any) -> str:
    def repl(match: re.Match[str]) -> str:
        value = env.get(match.group(1))
        if value:
            return str(value)
        if match.group(2) is not None:
            return match.group(2)
        raise ValueError(f"Thiếu biến môi trường {match.group(1)}")

    return _ENV.sub(repl, text)


def build_provider(
    name: str, spec: AnthropicProviderSpec | OpenAICompatProviderSpec, secrets: SecretStore
) -> LLMProvider:
    if isinstance(spec, AnthropicProviderSpec):
        return ClaudeProvider(secrets, api_key_name=spec.api_key, name=name)
    config = OpenAICompatConfig(
        name=name,
        base_url=spec.base_url,
        api_key_name=spec.api_key,
        structured_output=spec.structured_output,
        stream_usage=spec.stream_usage,
        max_tokens_field=spec.max_tokens_field,
        timeout_seconds=spec.timeout_seconds,
        extra_body=spec.extra_body,
    )
    return OpenAICompatibleProvider(config, secrets)
