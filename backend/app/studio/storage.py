from __future__ import annotations

import re
import uuid
from pathlib import Path

from fastapi import HTTPException, UploadFile

from .config import get_settings

ALLOWED_EXT = {".wav", ".mp3", ".flac", ".ogg", ".m4a", ".aac", ".aif", ".aiff", ".opus", ".webm"}
FILE_ID_RE = re.compile(r"^[0-9a-f]{32}\.[a-z0-9]{2,5}$")
CHUNK = 1024 * 1024


async def save_upload(file: UploadFile) -> tuple[str, Path, int]:
    settings = get_settings()
    name = file.filename or ""
    ext = Path(name).suffix.lower()
    if ext not in ALLOWED_EXT:
        raise HTTPException(
            415,
            f"Unsupported file type {ext or '(none)'}; allowed: {', '.join(sorted(ALLOWED_EXT))}",
        )
    settings.uploads_path.mkdir(parents=True, exist_ok=True)
    file_id = f"{uuid.uuid4().hex}{ext}"
    dest = settings.uploads_path / file_id
    limit = settings.max_upload_mb * 1024 * 1024
    size = 0
    try:
        with dest.open("wb") as out:
            while chunk := await file.read(CHUNK):
                size += len(chunk)
                if size > limit:
                    raise HTTPException(413, f"File exceeds {settings.max_upload_mb} MB limit")
                out.write(chunk)
    except BaseException:
        dest.unlink(missing_ok=True)
        raise
    if size == 0:
        dest.unlink(missing_ok=True)
        raise HTTPException(400, "Empty file")
    return file_id, dest, size


def resolve_file(file_id: str) -> Path:
    if not FILE_ID_RE.match(file_id):
        raise HTTPException(400, "Invalid file id")
    path = get_settings().uploads_path / file_id
    if not path.is_file():
        raise HTTPException(404, "File not found")
    return path
