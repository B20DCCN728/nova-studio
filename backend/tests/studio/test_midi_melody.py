import io

import pretty_midi

from engine.harmony_engine.theory import build_progression, scale_pitch_classes
from engine.melody_engine.motif import generate_motif
from engine.midi_engine.export import midi_bytes, notes_to_midi, progression_to_midi


def test_progression_midi_roundtrip():
    chords = build_progression("F#", "minor", [1, 6, 3, 7], "extended")
    data = midi_bytes(progression_to_midi(chords, bpm=94, bars_per_chord=1))
    assert data[:4] == b"MThd"
    pm = pretty_midi.PrettyMIDI(io.BytesIO(data))
    assert [i.name for i in pm.instruments] == ["Chords", "Bass"]
    assert len(pm.instruments[0].notes) == 4 * 5
    assert (
        4 * 4 * 60 / 94 * 0.97 < pm.get_end_time() <= 4 * 4 * 60 / 94
    )  # notes release just before the bar line
    assert abs(pm.get_tempo_changes()[1][0] - 94) < 0.01


def test_motif_is_deterministic_and_in_scale():
    a = generate_motif("A", "minor", [1, 6, 3, 7], seed=11)
    b = generate_motif("A", "minor", [1, 6, 3, 7], seed=11)
    assert a["notes"] == b["notes"]
    pcs = set(scale_pitch_classes("A", "minor"))
    assert all(n["pitch"] % 12 in pcs for n in a["notes"])
    assert all(60 <= n["pitch"] <= 79 for n in a["notes"])
    assert a["total_beats"] == 16
    assert max(n["start_beat"] + n["duration_beats"] for n in a["notes"]) <= 16


def test_motif_midi():
    m = generate_motif(seed=3)
    pm = pretty_midi.PrettyMIDI(io.BytesIO(midi_bytes(notes_to_midi(m["notes"], bpm=120))))
    assert len(pm.instruments[0].notes) == len(m["notes"])
