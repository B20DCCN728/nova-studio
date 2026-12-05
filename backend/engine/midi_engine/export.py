"""MIDI composition/export built on pretty_midi."""

from __future__ import annotations

import io
from collections.abc import Iterable

import pretty_midi

from engine.harmony_engine.theory import Chord

PIANO = 0  # Acoustic Grand Piano
ELECTRIC_PIANO = 4
SYNTH_BASS = 38
LEAD = 80  # Square lead


def _beat_seconds(bpm: float) -> float:
    if not 30 <= bpm <= 300:
        raise ValueError("bpm must be between 30 and 300")
    return 60.0 / bpm


def progression_to_midi(
    chords: list[Chord],
    bpm: float = 90,
    bars_per_chord: float = 1,
    beats_per_bar: int = 4,
    velocity: int = 84,
    include_bass: bool = True,
    chord_program: int = ELECTRIC_PIANO,
) -> pretty_midi.PrettyMIDI:
    """Render chords as a sustained keys track plus an optional root-note bass track."""
    if bars_per_chord <= 0:
        raise ValueError("bars_per_chord must be positive")
    beat = _beat_seconds(bpm)
    pm = pretty_midi.PrettyMIDI(initial_tempo=float(bpm))
    pm.time_signature_changes.append(pretty_midi.TimeSignature(beats_per_bar, 4, 0.0))
    keys = pretty_midi.Instrument(program=chord_program, name="Chords")
    bass = pretty_midi.Instrument(program=SYNTH_BASS, name="Bass")
    chord_len = bars_per_chord * beats_per_bar * beat
    t = 0.0
    for chord in chords:
        upper, root = chord.notes[1:], chord.notes[0]
        for n in upper:
            keys.notes.append(
                pretty_midi.Note(velocity=velocity, pitch=int(n), start=t, end=t + chord_len * 0.98)
            )
        if include_bass:
            bass_pitch = root - 12 if root >= 48 else root
            bass.notes.append(
                pretty_midi.Note(
                    velocity=min(127, velocity + 6),
                    pitch=int(bass_pitch),
                    start=t,
                    end=t + chord_len * 0.95,
                )
            )
        t += chord_len
    pm.instruments.append(keys)
    if include_bass:
        pm.instruments.append(bass)
    return pm


def notes_to_midi(
    notes: Iterable[dict],
    bpm: float = 90,
    program: int = LEAD,
    name: str = "Motif",
    beats_per_bar: int = 4,
) -> pretty_midi.PrettyMIDI:
    """Notes are dicts with ``pitch``, ``start_beat``, ``duration_beats`` and optional ``velocity``."""
    beat = _beat_seconds(bpm)
    pm = pretty_midi.PrettyMIDI(initial_tempo=float(bpm))
    pm.time_signature_changes.append(pretty_midi.TimeSignature(beats_per_bar, 4, 0.0))
    inst = pretty_midi.Instrument(program=program, name=name)
    for n in notes:
        start = float(n["start_beat"]) * beat
        end = start + float(n["duration_beats"]) * beat
        inst.notes.append(
            pretty_midi.Note(
                velocity=int(n.get("velocity", 90)), pitch=int(n["pitch"]), start=start, end=end
            )
        )
    pm.instruments.append(inst)
    return pm


def midi_bytes(pm: pretty_midi.PrettyMIDI) -> bytes:
    buf = io.BytesIO()
    pm.write(buf)
    return buf.getvalue()
