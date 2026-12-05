"""Image processing for project artwork and artist photos (Pillow).

Produces WebP renditions and a small colour palette so the UI can tint headers
and backgrounds from the artwork, the way modern music players do.
"""

from __future__ import annotations

from pathlib import Path

SIZES = {"sm": 320, "md": 800, "lg": 1600}
MAX_PIXELS = 40_000_000


def _hex(rgb) -> str:
    return "#{:02x}{:02x}{:02x}".format(*[int(c) for c in rgb[:3]])


def _luma(rgb) -> float:
    r, g, b = (c / 255 for c in rgb[:3])
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def palette(img, colors: int = 5) -> dict:
    """Dominant colour plus a vivid accent, ignoring near-black/near-white pixels."""
    from PIL import Image

    small = img.convert("RGB").copy()
    small.thumbnail((96, 96))
    q = small.quantize(colors=8, method=Image.Quantize.MEDIANCUT)
    pal = q.getpalette()[: 8 * 3]
    counts = sorted(q.getcolors() or [], reverse=True)
    swatches = []
    for count, idx in counts:
        rgb = tuple(pal[idx * 3 : idx * 3 + 3])
        swatches.append((count, rgb))
    usable = [s for s in swatches if 0.06 < _luma(s[1]) < 0.94] or swatches

    def saturation(rgb) -> float:
        mx, mn = max(rgb) / 255, min(rgb) / 255
        return 0.0 if mx == 0 else (mx - mn) / mx

    dominant = usable[0][1]
    vivid = max(usable, key=lambda s: saturation(s[1]) * (0.5 + s[0] / max(1, usable[0][0])))[1]
    return {
        "dominant": _hex(dominant),
        "accent": _hex(vivid),
        "is_dark": _luma(dominant) < 0.5,
        "swatches": [_hex(s[1]) for s in swatches[:colors]],
    }


def process_image(src: Path, out_dir: Path) -> dict:
    """Validate, orient and render WebP sizes. Returns width, height and palette."""
    from PIL import Image, ImageOps

    Image.MAX_IMAGE_PIXELS = MAX_PIXELS
    with Image.open(src) as probe:
        probe.verify()
    with Image.open(src) as opened:
        oriented = ImageOps.exif_transpose(opened)
        has_alpha = oriented.mode in ("RGBA", "LA") or (
            oriented.mode == "P" and "transparency" in oriented.info
        )
        im = oriented.convert("RGBA" if has_alpha else "RGB")
        out_dir.mkdir(parents=True, exist_ok=True)
        for name, edge in SIZES.items():
            copy = im.copy()
            copy.thumbnail((edge, edge), Image.Resampling.LANCZOS)
            copy.save(out_dir / f"{name}.webp", "WEBP", quality=84, method=5)
        pal = palette(im)
        # A tiny blurred version for instant placeholders (data URL friendly)
        tiny = im.convert("RGB").copy()
        tiny.thumbnail((24, 24))
        tiny.save(out_dir / "blur.webp", "WEBP", quality=50)
        return {"width": im.width, "height": im.height, "palette": pal}
