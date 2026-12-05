from __future__ import annotations

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response

from engine.harmony_engine.theory import build_progression, scale_notes
from engine.melody_engine.motif import generate_motif
from engine.midi_engine.export import midi_bytes, notes_to_midi, progression_to_midi

from ..schemas import MotifRequest, ProgressionRequest

router = APIRouter(prefix="/music", tags=["music"])


def _safe_name(*parts) -> str:
    return "_".join(str(p).replace("#", "s").replace(" ", "") for p in parts)


@router.post("/progression")
def preview_progression(body: ProgressionRequest):
    try:
        chords = build_progression(body.key, body.scale, body.degrees, body.quality)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    seconds_per_chord = body.bars_per_chord * 4 * 60.0 / body.bpm
    return {
        "key": body.key,
        "scale": body.scale,
        "scale_notes": scale_notes(body.key, body.scale),
        "quality": body.quality,
        "bpm": body.bpm,
        "bars_per_chord": body.bars_per_chord,
        "duration_seconds": round(seconds_per_chord * len(chords), 3),
        "chords": [c.to_dict() for c in chords],
    }


@router.post("/midi", response_class=Response, responses={200: {"content": {"audio/midi": {}}}})
def export_midi(body: ProgressionRequest):
    try:
        chords = build_progression(body.key, body.scale, body.degrees, body.quality)
        pm = progression_to_midi(
            chords, bpm=body.bpm, bars_per_chord=body.bars_per_chord, include_bass=body.include_bass
        )
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    filename = _safe_name("progression", body.key, body.scale, int(body.bpm)) + ".mid"
    return Response(
        midi_bytes(pm),
        media_type="audio/midi",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/motif")
def motif(body: MotifRequest):
    if body.high - body.low < 7:
        raise HTTPException(422, "high must be at least 7 semitones above low")
    try:
        result = generate_motif(
            body.key,
            body.scale,
            body.degrees,
            body.bars_per_chord,
            body.density,
            body.low,
            body.high,
            body.seed,
        )
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    if body.format == "midi":
        filename = _safe_name("motif", body.key, body.scale, body.seed) + ".mid"
        return Response(
            midi_bytes(notes_to_midi(result["notes"], bpm=body.bpm)),
            media_type="audio/midi",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )
    result["bpm"] = body.bpm
    return result
