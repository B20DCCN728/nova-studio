"""Monophonic pitch tracking helpers (librosa pYIN).

Expects a dominant single voice, ideally an isolated vocal stem. On a full mix
the tracker will follow whatever is loudest and the result is not meaningful.
"""

from __future__ import annotations

import math
from pathlib import Path

import numpy as np

from engine.harmony_engine.theory import midi_to_name


def hz_to_midi(hz: float) -> float:
    return 69.0 + 12.0 * math.log2(hz / 440.0)


def cents_off(hz: float) -> float:
    """Deviation in cents from the nearest equal-tempered semitone (-50..+50)."""
    m = hz_to_midi(hz)
    return (m - round(m)) * 100.0


def summarize_f0(
    times: np.ndarray, f0: np.ndarray, voiced: np.ndarray, max_points: int = 600
) -> dict:
    voiced_mask = voiced & np.isfinite(f0)
    voiced_hz = f0[voiced_mask]
    step = max(1, int(math.ceil(len(times) / max_points)))
    frames = []
    for i in range(0, len(times), step):
        hz = f0[i]
        if voiced_mask[i]:
            m = hz_to_midi(float(hz))
            frames.append(
                {
                    "t": round(float(times[i]), 3),
                    "hz": round(float(hz), 2),
                    "midi": round(m, 2),
                    "note": midi_to_name(int(round(m))),
                    "voiced": True,
                }
            )
        else:
            frames.append(
                {
                    "t": round(float(times[i]), 3),
                    "hz": None,
                    "midi": None,
                    "note": None,
                    "voiced": False,
                }
            )

    if voiced_hz.size == 0:
        return {
            "voiced_ratio": 0.0,
            "median_note": None,
            "range": None,
            "mean_abs_cents_off": None,
            "frames": frames,
            "warnings": ["No stable pitch detected. Use an isolated, dry vocal recording."],
        }
    midis = np.array([hz_to_midi(float(h)) for h in voiced_hz])
    cents = np.array([cents_off(float(h)) for h in voiced_hz])
    low, high = np.percentile(midis, [5, 95])
    # Histogram of the most used notes
    rounded = np.round(midis).astype(int)
    uniq, counts = np.unique(rounded, return_counts=True)
    order = np.argsort(-counts)[:8]
    warnings = []
    ratio = float(voiced_mask.mean())
    if ratio < 0.2:
        warnings.append("Little voiced audio detected; results may be unreliable.")
    return {
        "voiced_ratio": round(ratio, 3),
        "median_note": midi_to_name(int(round(float(np.median(midis))))),
        "median_hz": round(float(np.median(voiced_hz)), 2),
        "range": {
            "low_note": midi_to_name(int(round(low))),
            "high_note": midi_to_name(int(round(high))),
            "semitones": round(float(high - low), 1),
        },
        "mean_abs_cents_off": round(float(np.mean(np.abs(cents))), 1),
        "note_histogram": [
            {"note": midi_to_name(int(uniq[i])), "frames": int(counts[i])} for i in order
        ],
        "frames": frames,
        "warnings": warnings,
    }


def track_pitch(
    y: np.ndarray, sr: int, fmin_note: str = "C2", fmax_note: str = "C6", max_points: int = 600
) -> dict:
    import librosa

    if y.ndim > 1:
        y = librosa.to_mono(y)
    fmin, fmax = librosa.note_to_hz(fmin_note), librosa.note_to_hz(fmax_note)
    f0, voiced, _prob = librosa.pyin(
        y.astype(np.float32), fmin=fmin, fmax=fmax, sr=sr, frame_length=2048
    )
    times = librosa.times_like(f0, sr=sr)
    out = summarize_f0(times, f0, voiced.astype(bool), max_points)
    out["duration_seconds"] = round(len(y) / sr, 3)
    out["fmin"], out["fmax"] = fmin_note, fmax_note
    return out


def track_pitch_file(path: str | Path, max_seconds: float = 180, sr: int = 22050, **kw) -> dict:
    import librosa

    y, sr_out = librosa.load(str(path), sr=sr, mono=True, duration=max_seconds)
    return track_pitch(y, int(sr_out), **kw)
