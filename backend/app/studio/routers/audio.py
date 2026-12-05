from __future__ import annotations

from fastapi import APIRouter, File, HTTPException, Query, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse

from engine.audio_analysis.analyzer import analyze_file

from ..config import get_settings
from ..storage import resolve_file, save_upload

router = APIRouter(prefix="/audio", tags=["audio"])


@router.post("/analyze")
async def analyze_audio(
    file: UploadFile = File(...),
    waveform_points: int = Query(800, ge=16, le=4000),
    keep: bool = Query(
        True, description="Keep the upload in storage so it can be downloaded later"
    ),
):
    file_id, path, size = await save_upload(file)
    try:
        result = await run_in_threadpool(
            analyze_file, path, get_settings().max_analysis_seconds, waveform_points
        )
    except Exception as exc:  # decoding errors from soundfile/audioread
        path.unlink(missing_ok=True)
        raise HTTPException(
            422, f"Could not decode audio ({exc.__class__.__name__}). Try WAV, or install FFmpeg."
        ) from exc
    if not keep:
        path.unlink(missing_ok=True)
    return {
        "file_id": file_id if keep else None,
        "filename": file.filename,
        "size_bytes": size,
        "analysis": result,
    }


@router.get("/{file_id}")
def download_audio(file_id: str):
    path = resolve_file(file_id)
    return FileResponse(path, filename=file_id)
