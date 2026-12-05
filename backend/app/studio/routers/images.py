"""Image assets (covers, artist photos, backgrounds) with mandatory credit + license."""

from __future__ import annotations

import re
import shutil
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from engine.audio_engine.images import SIZES, process_image

from ..config import get_settings, media_root
from ..db import get_db
from ..models import ImageAsset
from ..schemas import ImageKind, ImageOut, ImageUpdate, LicenseName

router = APIRouter(prefix="/images", tags=["images"])
ID_RE = re.compile(r"^[0-9a-f]{32}$")
IMAGE_EXT = {".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp", ".tif", ".tiff"}


def image_dir(image_id: str) -> Path:
    if not ID_RE.match(image_id):
        raise HTTPException(400, "Invalid image id")
    return media_root() / "images" / image_id


def _get(db: Session, image_id: str) -> ImageAsset:
    img = db.get(ImageAsset, image_id) if ID_RE.match(image_id) else None
    if img is None:
        raise HTTPException(404, "Image not found")
    return img


@router.get("", response_model=list[ImageOut])
def list_images(
    project_id: int | None = None, kind: ImageKind | None = None, db: Session = Depends(get_db)
):
    q = select(ImageAsset).order_by(ImageAsset.created_at.desc())
    if project_id is not None:
        q = q.where(ImageAsset.project_id == project_id)
    if kind is not None:
        q = q.where(ImageAsset.kind == kind)
    return list(db.scalars(q))


@router.post("", response_model=ImageOut, status_code=201)
async def upload_image(
    file: UploadFile = File(...),
    credit: str = Form(..., min_length=1, max_length=300, description="Who made the image"),
    license: LicenseName = Form(..., description="Your right to use it"),
    kind: ImageKind = Form("cover"),
    project_id: int | None = Form(None),
    source_url: str | None = Form(None, max_length=500),
    db: Session = Depends(get_db),
):
    ext = Path(file.filename or "").suffix.lower()
    if ext not in IMAGE_EXT:
        raise HTTPException(415, f"Unsupported image type {ext or '(none)'}")
    data = await file.read(get_settings().max_image_mb * 1024 * 1024 + 1)
    if len(data) > get_settings().max_image_mb * 1024 * 1024:
        raise HTTPException(413, f"Image exceeds {get_settings().max_image_mb} MB")
    if not data:
        raise HTTPException(400, "Empty file")
    image_id = uuid.uuid4().hex
    d = image_dir(image_id)
    d.mkdir(parents=True, exist_ok=True)
    src = d / f"original{ext}"
    src.write_bytes(data)
    try:
        meta = await run_in_threadpool(process_image, src, d)
    except Exception as exc:  # noqa: BLE001
        shutil.rmtree(d, ignore_errors=True)
        raise HTTPException(422, f"Could not read image ({exc.__class__.__name__})") from exc
    img = ImageAsset(
        id=image_id,
        project_id=project_id,
        kind=kind,
        original_filename=(file.filename or "image")[:300],
        width=meta["width"],
        height=meta["height"],
        palette=meta["palette"],
        credit=credit.strip(),
        license=license,
        source_url=source_url,
    )
    db.add(img)
    db.commit()
    db.refresh(img)
    return img


@router.get("/{image_id}", response_model=ImageOut)
def read_image(image_id: str, db: Session = Depends(get_db)):
    return _get(db, image_id)


@router.get("/{image_id}/{size}.webp")
def image_file(image_id: str, size: str):
    if size not in SIZES and size != "blur":
        raise HTTPException(400, "size must be sm, md, lg or blur")
    f = image_dir(image_id) / f"{size}.webp"
    if not f.is_file():
        raise HTTPException(404, "Image not found")
    return FileResponse(
        f, media_type="image/webp", headers={"Cache-Control": "public, max-age=31536000, immutable"}
    )


@router.patch("/{image_id}", response_model=ImageOut)
def update_image(image_id: str, body: ImageUpdate, db: Session = Depends(get_db)):
    img = _get(db, image_id)
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(img, k, v)
    db.commit()
    db.refresh(img)
    return img


@router.delete("/{image_id}", status_code=204)
def delete_image(image_id: str, db: Session = Depends(get_db)):
    img = _get(db, image_id)
    shutil.rmtree(image_dir(img.id), ignore_errors=True)
    db.delete(img)
    db.commit()
    return Response(status_code=204)
