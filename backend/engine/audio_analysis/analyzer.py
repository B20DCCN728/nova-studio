"""librosa-based audio intelligence.

All outputs are *estimates*. Tempo can land on half/double time, and key
estimation on a full mix is ambiguous (relative major/minor in particular).
"""

from __future__ import annotations

from pathlib import Path

import numpy as np

from engine.audio_engine.levels import level_summary, waveform_peaks
from engine.harmony_engine.theory import NOTE_NAMES

# Krumhansl-Kessler key profiles
MAJOR_PROFILE = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88])
MINOR_PROFILE = np.array([6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])

DEFAULT_SR = 22050


def estimate_key(chroma_mean: np.ndarray) -> dict:
    """Correlate a 12-bin mean chroma vector with the 24 rotated key profiles."""
    chroma_mean = np.asarray(chroma_mean, dtype=float)
    if chroma_mean.shape != (12,):
        raise ValueError("chroma vector must have 12 bins")
    if np.allclose(chroma_mean, chroma_mean[0]):
        return {"key": None, "mode": None, "label": "unknown", "confidence": 0.0, "candidates": []}
    scores = []
    for tonic in range(12):
        for mode, profile in (("major", MAJOR_PROFILE), ("minor", MINOR_PROFILE)):
            r = float(np.corrcoef(chroma_mean, np.roll(profile, tonic))[0, 1])
            scores.append((r, NOTE_NAMES[tonic], mode))
    scores.sort(reverse=True)
    best, second = scores[0], scores[1]
    return {
        "key": best[1],
        "mode": best[2],
        "label": f"{best[1]} {best[2]}",
        "confidence": round(max(0.0, best[0] - second[0]) + max(0.0, best[0]) * 0.5, 3),
        "correlation": round(best[0], 3),
        "candidates": [{"label": f"{k} {m}", "correlation": round(r, 3)} for r, k, m in scores[:4]],
    }


def _scalar_tempo(tempo) -> float:
    arr = np.atleast_1d(np.asarray(tempo, dtype=float))
    return float(arr[0]) if arr.size else 0.0


def analyze_signal(y: np.ndarray, sr: int, waveform_points: int = 800) -> dict:
    import librosa  # imported lazily: heavy

    if y.ndim > 1:
        y = librosa.to_mono(y)
    y = np.nan_to_num(y.astype(np.float32))
    duration = float(len(y) / sr) if sr else 0.0
    result: dict = {
        "sample_rate": int(sr),
        "duration_seconds": round(duration, 3),
        "levels": level_summary(y),
        "waveform": waveform_peaks(y, waveform_points),
    }
    if duration < 0.5 or float(np.max(np.abs(y))) < 1e-4:
        result.update(
            {
                "tempo_bpm": None,
                "beat_count": 0,
                "key": estimate_key(np.ones(12)),
                "rms": {"mean": 0.0, "max": 0.0, "curve": []},
                "chroma_mean": [0.0] * 12,
                "mfcc_mean": [],
                "spectral_centroid_hz": None,
                "warnings": ["Audio is too short or silent for reliable analysis."],
            }
        )
        return result

    hop = 512
    onset_env = librosa.onset.onset_strength(y=y, sr=sr, hop_length=hop)
    tempo, beats = librosa.beat.beat_track(onset_envelope=onset_env, sr=sr, hop_length=hop)
    tempo_bpm = _scalar_tempo(tempo)

    rms = librosa.feature.rms(y=y, hop_length=hop)[0]
    curve_idx = np.linspace(0, len(rms) - 1, num=min(200, len(rms)), dtype=int)

    # Harmonic component gives a cleaner chroma for key estimation.
    y_harm = librosa.effects.harmonic(y)
    chroma = librosa.feature.chroma_cqt(y=y_harm, sr=sr, hop_length=hop)
    chroma_mean = chroma.mean(axis=1)
    mfcc = librosa.feature.mfcc(y=y, sr=sr, n_mfcc=13)
    centroid = librosa.feature.spectral_centroid(y=y, sr=sr, hop_length=hop)

    warnings = []
    if tempo_bpm and (tempo_bpm < 70 or tempo_bpm > 170):
        warnings.append("Tempo may be detected at half or double time; verify by ear.")
    key = estimate_key(chroma_mean)
    if key["confidence"] < 0.1:
        warnings.append(
            "Key estimate is ambiguous; relative major/minor or modal centres are likely."
        )

    result.update(
        {
            "tempo_bpm": round(tempo_bpm, 2) if tempo_bpm else None,
            "tempo_alternatives": [round(tempo_bpm / 2, 2), round(tempo_bpm * 2, 2)]
            if tempo_bpm
            else [],
            "beat_count": int(len(beats)),
            "beat_times": [
                round(float(t), 3)
                for t in librosa.frames_to_time(beats, sr=sr, hop_length=hop)[:512]
            ],
            "key": key,
            "rms": {
                "mean": round(float(rms.mean()), 5),
                "max": round(float(rms.max()), 5),
                "curve": [round(float(rms[i]), 5) for i in curve_idx],
            },
            "chroma_mean": [round(float(v), 4) for v in chroma_mean],
            "chroma_labels": NOTE_NAMES,
            "mfcc_mean": [round(float(v), 3) for v in mfcc.mean(axis=1)],
            "mfcc_std": [round(float(v), 3) for v in mfcc.std(axis=1)],
            "spectral_centroid_hz": round(float(centroid.mean()), 1),
            "warnings": warnings,
        }
    )
    return result


def load_audio(
    path: str | Path, sr: int = DEFAULT_SR, max_seconds: float | None = 600
) -> tuple[np.ndarray, int]:
    import librosa

    y, sr_out = librosa.load(str(path), sr=sr, mono=True, duration=max_seconds)
    return y, int(sr_out)


def analyze_file(
    path: str | Path, max_seconds: float | None = 600, waveform_points: int = 800
) -> dict:
    y, sr = load_audio(path, max_seconds=max_seconds)
    out = analyze_signal(y, sr, waveform_points)
    out["analyzed_seconds_cap"] = max_seconds
    return out
