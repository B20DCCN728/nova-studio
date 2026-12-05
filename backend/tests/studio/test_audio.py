import numpy as np
import pytest

from engine.audio_analysis.analyzer import (
    MAJOR_PROFILE,
    MINOR_PROFILE,
    analyze_signal,
    estimate_key,
)
from engine.audio_engine.levels import crest_factor_db, peak_dbfs, rms_dbfs, waveform_peaks
from engine.vocal_engine.pitch import cents_off, hz_to_midi, track_pitch


def test_levels_of_sine():
    t = np.arange(22050) / 22050
    y = 0.5 * np.sin(2 * np.pi * 440 * t)
    assert peak_dbfs(y) == pytest.approx(-6.02, abs=0.05)
    assert rms_dbfs(y) == pytest.approx(-9.03, abs=0.05)
    assert crest_factor_db(y) == pytest.approx(3.01, abs=0.05)


def test_waveform_peaks_shape():
    y = np.linspace(-1, 1, 10_000)
    w = waveform_peaks(y, 100)
    assert w["points"] == 100 and len(w["min"]) == len(w["max"]) == 100
    assert w["min"][0] == -1.0 and w["max"][-1] == 1.0


@pytest.mark.parametrize("tonic", [0, 4, 9])
def test_estimate_key_from_profiles(tonic):
    names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
    assert estimate_key(np.roll(MAJOR_PROFILE, tonic))["label"] == f"{names[tonic]} major"
    assert estimate_key(np.roll(MINOR_PROFILE, tonic))["label"] == f"{names[tonic]} minor"


def test_estimate_key_flat_input():
    assert estimate_key(np.ones(12))["key"] is None


def test_analyze_signal_triad_and_clicks():
    import io

    import soundfile as sf

    from tests.studio.conftest import make_wav

    y, sr = sf.read(io.BytesIO(make_wav(seconds=6)), dtype="float32")
    r = analyze_signal(y, sr, 200)
    assert r["key"]["label"] == "A major"
    assert r["tempo_bpm"] is not None and 100 <= r["tempo_bpm"] <= 140
    assert r["waveform"]["points"] == 200
    assert len(r["chroma_mean"]) == 12 and len(r["mfcc_mean"]) == 13


def test_silence_is_handled():
    r = analyze_signal(np.zeros(22050 * 2, dtype=np.float32), 22050)
    assert r["tempo_bpm"] is None and r["warnings"]


def test_pitch_helpers():
    assert hz_to_midi(440) == pytest.approx(69)
    assert cents_off(440 * 2 ** (10 / 1200)) == pytest.approx(10, abs=0.01)


def test_track_pitch_sine():
    sr = 22050
    t = np.arange(sr * 2) / sr
    r = track_pitch((0.5 * np.sin(2 * np.pi * 220 * t)).astype(np.float32), sr)
    assert r["median_note"] == "A3"
    assert r["voiced_ratio"] > 0.8
    assert r["mean_abs_cents_off"] < 10
