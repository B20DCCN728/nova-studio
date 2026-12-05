"""Tracks: upload once, stream everywhere.

Progressive streams (Opus/AAC) support HTTP Range, ETag and Last-Modified via
Starlette's FileResponse. HLS renditions are generated on request (or always
with AUTO_HLS=true) and served as static files.
"""

from __future__ import annotations

import logging
import re
import shutil
import uuid
from pathlib import Path

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    Request,
    Response,
    UploadFile,
)
from fastapi.responses import FileResponse, JSONResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from engine.audio_analysis.analyzer import analyze_signal, load_audio
from engine.audio_engine import transcode as tc

from ..config import get_settings, media_root
from ..db import get_db, new_session
from ..models import Track
from ..schemas import TrackKind, TrackOut, TrackUpdate
from ..storage import ALLOWED_EXT, CHUNK

log = logging.getLogger("music_ai_studio.tracks")
router = APIRouter(prefix="/tracks", tags=["tracks"])

ID_RE = re.compile(r"^[0-9a-f]{32}$")
HLS_FILE_RE = re.compile(r"^(master\.m3u8|v\d/(index\.m3u8|init_\d\.mp4|seg_\d{3,5}\.m4s))$")
MEDIA_TYPES = {".m3u8": "application/vnd.apple.mpegurl", ".mp4": "audio/mp4", ".m4s": "audio/mp4"}
STREAM_FILES = {"opus": ("stream.ogg", "audio/ogg"), "aac": ("stream.m4a", "audio/mp4")}
IMMUTABLE = "public, max-age=31536000, immutable"


def track_dir(track_id: str) -> Path:
    if not ID_RE.match(track_id):
        raise HTTPException(400, "Invalid track id")
    return media_root() / "tracks" / track_id


def _get(db: Session, track_id: str) -> Track:
    if not ID_RE.match(track_id):
        raise HTTPException(400, "Invalid track id")
    t = db.get(Track, track_id)
    if t is None:
        raise HTTPException(404, "Track not found")
    return t


def _original(t: Track) -> Path:
    return track_dir(t.id) / f"original{t.original_ext}"


# ---------------------------------------------------------------- background jobs


def process_track(track_id: str, make_hls: bool = False) -> None:
    """Analyze, compute peaks and transcode. Runs in a worker thread."""
    db = new_session()
    try:
        t = db.get(Track, track_id)
        if t is None:
            return
        d = track_dir(t.id)
        src = _original(t)
        try:
            y, sr = load_audio(src, max_seconds=get_settings().max_analysis_seconds)
            analysis = analyze_signal(y, sr, waveform_points=256)
            analysis.pop("waveform", None)
            analysis.get("rms", {}).pop("curve", None)
            tc.write_json(d / "peaks.json", tc.multi_resolution_peaks(y))
            t.analysis = analysis
            # duration of the whole file, not just the analysed window
            import soundfile as sf  # noqa: PLC0415

            try:
                t.duration_seconds = round(float(sf.info(str(src)).duration), 3)
            except Exception:  # noqa: BLE001  (mp3/m4a decoded via audioread)
                t.duration_seconds = analysis.get("duration_seconds")
        except Exception as exc:  # noqa: BLE001
            t.status, t.error = "error", f"Could not decode audio: {exc.__class__.__name__}"
            db.commit()
            return

        formats = {"opus": False, "aac": False}
        if tc.ffmpeg_path():
            for fmt, fn in (("opus", tc.transcode_opus), ("aac", tc.transcode_aac)):
                try:
                    fn(src, d / STREAM_FILES[fmt][0])
                    formats[fmt] = True
                except Exception as exc:  # noqa: BLE001
                    log.warning("transcode %s failed for %s: %s", fmt, t.id, exc)
        t.formats = formats
        t.status, t.error = "ready", None
        db.commit()
        if make_hls and tc.ffmpeg_path():
            build_hls(track_id)
    finally:
        db.close()


def build_hls(track_id: str) -> None:
    db = new_session()
    try:
        t = db.get(Track, track_id)
        if t is None:
            return
        out = track_dir(t.id) / "hls"
        shutil.rmtree(out, ignore_errors=True)
        try:
            tc.package_hls(_original(t), out)
            t.hls_status = "ready"
        except Exception as exc:  # noqa: BLE001
            log.warning("HLS failed for %s: %s", t.id, exc)
            t.hls_status = "error"
        db.commit()
    finally:
        db.close()


# ---------------------------------------------------------------- endpoints


@router.get("", response_model=list[TrackOut])
def list_tracks(project_id: int | None = None, db: Session = Depends(get_db), limit: int = 200):
    q = select(Track).order_by(Track.created_at.desc()).limit(max(1, min(limit, 500)))
    if project_id is not None:
        q = q.where(Track.project_id == project_id)
    return list(db.scalars(q))


@router.post("", response_model=TrackOut, status_code=201)
async def upload_track(
    background: BackgroundTasks,
    file: UploadFile = File(...),
    title: str | None = Form(None),
    artist: str | None = Form(None),
    kind: TrackKind = Form("demo"),
    project_id: int | None = Form(None),
    hls: bool = Form(False),
    db: Session = Depends(get_db),
):
    settings = get_settings()
    name = file.filename or "audio"
    ext = Path(name).suffix.lower()
    if ext not in ALLOWED_EXT:
        raise HTTPException(415, f"Unsupported file type {ext or '(none)'}")
    track_id = uuid.uuid4().hex
    d = track_dir(track_id)
    d.mkdir(parents=True, exist_ok=True)
    dest = d / f"original{ext}"
    limit, size = settings.max_upload_mb * 1024 * 1024, 0
    try:
        with dest.open("wb") as out:
            while chunk := await file.read(CHUNK):
                size += len(chunk)
                if size > limit:
                    raise HTTPException(413, f"File exceeds {settings.max_upload_mb} MB limit")
                out.write(chunk)
        if size == 0:
            raise HTTPException(400, "Empty file")
    except BaseException:
        shutil.rmtree(d, ignore_errors=True)
        raise
    t = Track(
        id=track_id,
        project_id=project_id,
        title=(title or Path(name).stem)[:200],
        artist=artist,
        kind=kind,
        original_filename=name[:300],
        original_ext=ext,
        size_bytes=size,
        status="processing",
        formats={},
        hls_status="processing" if (hls or settings.auto_hls) else "none",
    )
    db.add(t)
    db.commit()
    db.refresh(t)
    background.add_task(process_track, track_id, hls or settings.auto_hls)
    return t


@router.get("/{track_id}", response_model=TrackOut)
def read_track(track_id: str, db: Session = Depends(get_db)):
    return _get(db, track_id)


@router.patch("/{track_id}", response_model=TrackOut)
def update_track(track_id: str, body: TrackUpdate, db: Session = Depends(get_db)):
    t = _get(db, track_id)
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(t, k, v)
    db.commit()
    db.refresh(t)
    return t


@router.delete("/{track_id}", status_code=204)
def delete_track(track_id: str, db: Session = Depends(get_db)):
    t = _get(db, track_id)
    shutil.rmtree(track_dir(t.id), ignore_errors=True)
    db.delete(t)
    db.commit()
    return Response(status_code=204)


@router.get("/{track_id}/stream")
def stream(
    track_id: str,
    request: Request,
    format: str = Query("auto", pattern="^(auto|opus|aac|original)$"),
    db: Session = Depends(get_db),
):
    """Progressive stream with Range support. ``auto`` picks Opus unless the client prefers AAC."""
    t = _get(db, track_id)
    d = track_dir(t.id)
    fmt = format
    if fmt == "auto":
        ua = request.headers.get("user-agent", "")
        safari = "Safari" in ua and "Chrome" not in ua and "Chromium" not in ua
        fmt = "aac" if safari else "opus"
    if fmt in STREAM_FILES and (t.formats or {}).get(fmt):
        fn, media = STREAM_FILES[fmt]
        path = d / fn
    else:
        # fall back to the other rendition, then the original upload
        other = next((f for f in STREAM_FILES if (t.formats or {}).get(f)), None)
        if other and fmt != "original":
            fn, media = STREAM_FILES[other]
            path = d / fn
        else:
            path, media = _original(t), None
    if not path.is_file():
        raise HTTPException(404, "Stream not available")
    return FileResponse(path, media_type=media, headers={"Cache-Control": "private, max-age=3600"})


@router.get("/{track_id}/peaks")
def peaks(track_id: str, level: int = Query(1024), db: Session = Depends(get_db)):
    t = _get(db, track_id)
    path = track_dir(t.id) / "peaks.json"
    if not path.is_file():
        raise HTTPException(409 if t.status == "processing" else 404, "Peaks not ready")
    import json  # noqa: PLC0415

    data = json.loads(path.read_text(encoding="utf-8"))
    key = min(data, key=lambda k: abs(int(k) - level))
    return JSONResponse(data[key], headers={"Cache-Control": "private, max-age=86400"})


@router.post("/{track_id}/hls", response_model=TrackOut, status_code=202)
def request_hls(track_id: str, background: BackgroundTasks, db: Session = Depends(get_db)):
    t = _get(db, track_id)
    if not tc.ffmpeg_path():
        raise HTTPException(501, "FFmpeg is required for HLS packaging")
    if t.hls_status != "processing" or not (track_dir(t.id) / "hls").exists():
        t.hls_status = "processing"
        db.commit()
        background.add_task(build_hls, t.id)
    db.refresh(t)
    return t


@router.get("/{track_id}/hls/{path:path}")
def hls_file(track_id: str, path: str, db: Session = Depends(get_db)):
    t = _get(db, track_id)
    if not HLS_FILE_RE.match(path):
        raise HTTPException(400, "Invalid HLS path")
    f = track_dir(t.id) / "hls" / path
    if not f.is_file():
        raise HTTPException(404, "HLS file not found")
    cache = "no-cache" if path.endswith(".m3u8") else IMMUTABLE
    return FileResponse(f, media_type=MEDIA_TYPES[f.suffix], headers={"Cache-Control": cache})
