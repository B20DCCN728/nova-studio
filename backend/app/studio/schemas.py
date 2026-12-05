from __future__ import annotations

from datetime import datetime
from typing import Annotated, Any, Literal, get_args

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, field_validator

from engine.harmony_engine.theory import SCALES, parse_note

ScaleName = Literal[
    "major",
    "minor",
    "harmonic_minor",
    "melodic_minor",
    "dorian",
    "phrygian",
    "lydian",
    "mixolydian",
    "locrian",
]
Quality = Literal["triad", "seventh", "extended"]
Status = Literal["idea", "writing", "recording", "mixing", "mastering", "released", "archived"]

if set(get_args(ScaleName)) != set(SCALES):  # giữ đồng bộ với engine
    raise RuntimeError("ScaleName lệch với engine.harmony_engine.theory.SCALES")


def _check_key(v: str) -> str:
    parse_note(v)
    return v.strip()


KeyName = Annotated[str, Field(min_length=1, max_length=8), AfterValidator(_check_key)]


class ProjectBase(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    artist: str | None = Field(default=None, max_length=200)
    genre: str | None = Field(default=None, max_length=100)
    status: Status = "idea"
    bpm: float | None = Field(default=None, ge=30, le=300)
    key: KeyName | None = None
    scale: ScaleName | None = None
    lyrics: str | None = Field(default=None, max_length=50_000)
    notes: str | None = Field(default=None, max_length=20_000)
    data: dict[str, Any] | None = None


class ProjectCreate(ProjectBase):
    pass


class ProjectUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    artist: str | None = Field(default=None, max_length=200)
    genre: str | None = Field(default=None, max_length=100)
    status: Status | None = None
    bpm: float | None = Field(default=None, ge=30, le=300)
    key: KeyName | None = None
    scale: ScaleName | None = None
    lyrics: str | None = Field(default=None, max_length=50_000)
    notes: str | None = Field(default=None, max_length=20_000)
    data: dict[str, Any] | None = None


class ProjectOut(ProjectBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    created_at: datetime
    updated_at: datetime


class ProgressionRequest(BaseModel):
    key: KeyName = "C"
    scale: ScaleName = "major"
    degrees: list[int] = Field(default_factory=lambda: [1, 5, 6, 4], min_length=1, max_length=64)
    quality: Quality = "triad"
    bpm: float = Field(default=90, ge=30, le=300)
    bars_per_chord: float = Field(default=1, gt=0, le=16)
    include_bass: bool = True

    @field_validator("degrees")
    @classmethod
    def _deg(cls, v: list[int]) -> list[int]:
        if any(d < 1 or d > 7 for d in v):
            raise ValueError("degrees must be between 1 and 7")
        return v


class MotifRequest(BaseModel):
    key: KeyName = "A"
    scale: ScaleName = "minor"
    degrees: list[int] = Field(default_factory=lambda: [1, 6, 3, 7], min_length=1, max_length=32)
    bars_per_chord: int = Field(default=1, ge=1, le=8)
    density: Literal["sparse", "medium", "busy"] = "medium"
    low: int = Field(default=60, ge=0, le=120)
    high: int = Field(default=79, ge=7, le=127)
    seed: int | None = 7
    bpm: float = Field(default=90, ge=30, le=300)
    format: Literal["json", "midi"] = "json"


class LyricsRequest(BaseModel):
    text: str = Field(min_length=1, max_length=50_000)
    deviation_threshold: float = Field(default=0.35, gt=0, le=2)


class AgentRunRequest(BaseModel):
    prompt: str = Field(min_length=1, max_length=20_000)
    context: dict[str, Any] | None = None
    project_id: int | None = None
    temperature: float | None = Field(default=None, ge=0, le=2)
    max_tokens: int = Field(default=1200, ge=16, le=8000)


TrackKind = Literal["demo", "bounce", "reference", "stem", "vocal"]
ImageKind = Literal["cover", "artist", "background"]
LicenseName = Literal[
    "own-work",
    "commissioned",
    "cc0",
    "cc-by",
    "cc-by-sa",
    "unsplash",
    "pexels",
    "purchased-stock",
    "ai-generated",
    "other",
]


class TrackOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    project_id: int | None
    title: str
    artist: str | None
    kind: str
    original_filename: str
    size_bytes: int
    duration_seconds: float | None
    status: str
    error: str | None
    formats: dict[str, Any] | None
    hls_status: str
    analysis: dict[str, Any] | None
    cover_image_id: str | None
    created_at: datetime
    updated_at: datetime


class TrackUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    artist: str | None = Field(default=None, max_length=200)
    kind: TrackKind | None = None
    project_id: int | None = None
    cover_image_id: str | None = Field(default=None, max_length=32)


class ImageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    project_id: int | None
    kind: str
    original_filename: str
    width: int
    height: int
    palette: dict[str, Any] | None
    credit: str
    license: str
    source_url: str | None
    created_at: datetime


class ImageUpdate(BaseModel):
    kind: ImageKind | None = None
    project_id: int | None = None
    credit: str | None = Field(default=None, min_length=1, max_length=300)
    license: LicenseName | None = None
    source_url: str | None = Field(default=None, max_length=500)
