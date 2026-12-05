from __future__ import annotations

from fastapi import APIRouter, HTTPException

from engine.lyric_engine.analyzer import analyze_lyrics

from ..schemas import LyricsRequest

router = APIRouter(prefix="/lyrics", tags=["lyrics"])


@router.post("/analyze")
def analyze(body: LyricsRequest):
    try:
        return analyze_lyrics(body.text, body.deviation_threshold)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
