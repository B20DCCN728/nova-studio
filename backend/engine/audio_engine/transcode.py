"""FFmpeg wrappers for streaming renditions.

- Progressive: Opus in Ogg (Chrome, Firefox, Android, Edge) and AAC in MP4 with
  faststart (Safari/iOS, universal fallback). Both are served with HTTP Range.
- HLS: three AAC bitrates packaged as fMP4 segments with a master playlist,
  played natively by Safari and through hls.js elsewhere.
"""

from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

import numpy as np

HLS_BITRATES = (64, 128, 256)  # kbps


class FFmpegMissing(RuntimeError):
    pass


def ffmpeg_path() -> str | None:
    return shutil.which("ffmpeg")


def _run(args: list[str], timeout: float = 900, cwd: Path | None = None) -> None:
    exe = ffmpeg_path()
    if not exe:
        raise FFmpegMissing("FFmpeg is not installed or not on PATH")
    proc = subprocess.run(
        [exe, "-hide_banner", "-loglevel", "error", "-nostdin", "-y", *args],
        capture_output=True,
        text=True,
        timeout=timeout,
        cwd=cwd,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"ffmpeg failed: {proc.stderr.strip()[:400]}")


def transcode_opus(src: Path, dest: Path, bitrate_kbps: int = 160) -> Path:
    _run(
        [
            "-i",
            str(src),
            "-vn",
            "-map_metadata",
            "-1",
            "-c:a",
            "libopus",
            "-b:a",
            f"{bitrate_kbps}k",
            "-vbr",
            "on",
            str(dest),
        ]
    )
    return dest


def transcode_aac(src: Path, dest: Path, bitrate_kbps: int = 256) -> Path:
    _run(
        [
            "-i",
            str(src),
            "-vn",
            "-map_metadata",
            "-1",
            "-c:a",
            "aac",
            "-b:a",
            f"{bitrate_kbps}k",
            "-movflags",
            "+faststart",
            str(dest),
        ]
    )
    return dest


def package_hls(
    src: Path, out_dir: Path, segment_seconds: int = 6, bitrates: tuple[int, ...] = HLS_BITRATES
) -> Path:
    """Write ``out_dir/master.m3u8`` and ``out_dir/v{n}/{index.m3u8,init_{n}.mp4,seg_XXX.m4s}``."""
    out_dir.mkdir(parents=True, exist_ok=True)
    # Chạy trong out_dir với đường dẫn tương đối dạng "/": trên Windows, đường dẫn "\\" làm
    # ffmpeg ghi "v0\index.m3u8" vào master playlist và thả init_N.mp4 ra thư mục hiện hành.
    args = ["-i", str(src.resolve()), "-vn"]
    for _ in bitrates:
        args += ["-map", "0:a"]
    args += ["-c:a", "aac"]
    for i, b in enumerate(bitrates):
        args += [f"-b:a:{i}", f"{b}k"]
    args += [
        "-f",
        "hls",
        "-hls_time",
        str(segment_seconds),
        "-hls_playlist_type",
        "vod",
        "-hls_segment_type",
        "fmp4",
        "-hls_fmp4_init_filename",
        "init.mp4",
        "-master_pl_name",
        "master.m3u8",
        "-var_stream_map",
        " ".join(f"a:{i}" for i in range(len(bitrates))),
        "-hls_segment_filename",
        "v%v/seg_%03d.m4s",
        "v%v/index.m3u8",
    ]
    _run(args, cwd=out_dir)
    return out_dir / "master.m3u8"


def multi_resolution_peaks(y: np.ndarray, levels: tuple[int, ...] = (256, 1024, 4096)) -> dict:
    """Precomputed min/max peaks at several zoom levels for instant waveform drawing."""
    from engine.audio_engine.levels import waveform_peaks

    return {str(n): waveform_peaks(y, n) for n in levels}


def write_json(path: Path, data: dict) -> None:
    path.write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
