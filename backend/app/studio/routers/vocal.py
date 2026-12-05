from __future__ import annotations

from fastapi import APIRouter, File, HTTPException, Query, UploadFile
from fastapi.concurrency import run_in_threadpool

from engine.harmony_engine.theory import name_to_midi
from engine.vocal_engine.pitch import track_pitch_file

from ..storage import save_upload

router = APIRouter(prefix="/vocal", tags=["vocal"])


@router.post("/track-pitch")
async def track_pitch(
    file: UploadFile = File(...),
    fmin: str = Query("C2", description="Lowest expected note"),
    fmax: str = Query("C6", description="Highest expected note"),
    max_seconds: float = Query(120, gt=0, le=600),
    max_points: int = Query(600, ge=50, le=4000),
):
    try:
        if name_to_midi(fmax) - name_to_midi(fmin) < 12:
            raise ValueError("range too small")
    except ValueError as exc:
        raise HTTPException(
            422, "fmin/fmax must be note names like C2 and C6, at least an octave apart"
        ) from exc
    file_id, path, size = await save_upload(file)
    try:
        result = await run_in_threadpool(
            track_pitch_file,
            path,
            max_seconds,
            22050,
            fmin_note=fmin,
            fmax_note=fmax,
            max_points=max_points,
        )
    except Exception as exc:
        raise HTTPException(422, f"Could not analyse audio ({exc.__class__.__name__}).") from exc
    finally:
        path.unlink(missing_ok=True)
    return {"filename": file.filename, "size_bytes": size, "pitch": result}
