"""Waveform and loudness helpers (numpy only).

Levels are simple sample-domain measurements (dBFS). They are not LUFS / EBU R128
loudness and must not be used as a mastering target.
"""

from __future__ import annotations

import numpy as np

EPS = 1e-12


def to_db(x: float) -> float:
    return float(20.0 * np.log10(max(float(x), EPS)))


def peak_dbfs(y: np.ndarray) -> float:
    return to_db(np.max(np.abs(y))) if y.size else -240.0


def rms_dbfs(y: np.ndarray) -> float:
    return to_db(np.sqrt(np.mean(np.square(y, dtype=np.float64)))) if y.size else -240.0


def crest_factor_db(y: np.ndarray) -> float:
    return peak_dbfs(y) - rms_dbfs(y)


def clipping_ratio(y: np.ndarray, threshold: float = 0.999) -> float:
    return float(np.mean(np.abs(y) >= threshold)) if y.size else 0.0


def waveform_peaks(y: np.ndarray, points: int = 800) -> dict:
    """Downsample a signal to ``points`` min/max pairs for drawing."""
    points = max(16, min(int(points), 4000))
    if y.size == 0:
        return {"points": 0, "min": [], "max": []}
    n = min(points, y.size)
    edges = np.linspace(0, y.size, n + 1, dtype=int)
    mins, maxs = [], []
    for a, b in zip(edges[:-1], edges[1:]):
        seg = y[a : max(b, a + 1)]
        mins.append(round(float(seg.min()), 4))
        maxs.append(round(float(seg.max()), 4))
    return {"points": n, "min": mins, "max": maxs}


def level_summary(y: np.ndarray) -> dict:
    return {
        "peak_dbfs": round(peak_dbfs(y), 2),
        "rms_dbfs": round(rms_dbfs(y), 2),
        "crest_factor_db": round(crest_factor_db(y), 2),
        "clipping_ratio": round(clipping_ratio(y), 6),
    }
