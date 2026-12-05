"""Seeded, scale-based motif suggestions over a chord progression.

This is a rule-based idea generator (chord tones on strong beats, stepwise
scale motion on weak beats), not a trained melody model.
"""

from __future__ import annotations

import random

from engine.harmony_engine.theory import (
    Chord,
    build_progression,
    midi_to_name,
    prefers_flats,
    scale_pitch_classes,
)

# Rhythm cells in beats for one 4/4 bar. Rests are expressed as gaps.
RHYTHMS: dict[str, list[list[tuple[float, float]]]] = {
    "sparse": [
        [(0, 1.5), (2, 1.5)],
        [(0, 1), (1.5, 0.5), (2, 2)],
        [(0, 3), (3, 1)],
    ],
    "medium": [
        [(0, 1), (1, 0.5), (1.5, 0.5), (2, 1), (3, 1)],
        [(0, 0.5), (0.5, 0.5), (1, 1), (2.5, 0.5), (3, 1)],
        [(0, 1.5), (1.5, 0.5), (2, 0.5), (2.5, 0.5), (3, 1)],
    ],
    "busy": [
        [(i * 0.5, 0.5) for i in range(8)],
        [(0, 0.5), (0.5, 0.25), (0.75, 0.25), (1, 0.5), (1.5, 0.5), (2, 0.5), (2.5, 0.5), (3, 1)],
        [(0, 0.75), (0.75, 0.75), (1.5, 0.5), (2, 0.75), (2.75, 0.75), (3.5, 0.5)],
    ],
}


def _scale_midi_range(key: str, scale: str, low: int, high: int) -> list[int]:
    pcs = set(scale_pitch_classes(key, scale))
    return [m for m in range(low, high + 1) if m % 12 in pcs]


def _nearest(pool: list[int], target: int) -> int:
    return min(pool, key=lambda m: (abs(m - target), m))


def generate_motif(
    key: str = "A",
    scale: str = "minor",
    degrees: list[int] | None = None,
    bars_per_chord: int = 1,
    density: str = "medium",
    low: int = 60,
    high: int = 79,
    seed: int | None = 7,
) -> dict:
    """Return note events (beats) plus the chords they were built on."""
    if density not in RHYTHMS:
        raise ValueError(f"density must be one of {sorted(RHYTHMS)}")
    if not 0 <= low < high <= 127 or high - low < 7:
        raise ValueError("pitch range must span at least 7 semitones within 0..127")
    if bars_per_chord < 1 or bars_per_chord > 8:
        raise ValueError("bars_per_chord must be 1..8")
    degrees = degrees or [1, 6, 3, 7]
    rng = random.Random(seed)
    chords: list[Chord] = build_progression(key, scale, degrees, "seventh")
    pool = _scale_midi_range(key, scale, low, high)
    flats = prefers_flats(key, scale)
    cell = rng.choice(RHYTHMS[density])  # one repeating rhythm makes it feel like a motif
    notes: list[dict] = []
    prev = _nearest(pool, (low + high) // 2)
    bar = 0
    for chord in chords:
        chord_pcs = {(chord.root_pc + i) % 12 for i in (0, *chord.intervals)}
        chord_pool = [m for m in pool if m % 12 in chord_pcs] or pool
        for _ in range(bars_per_chord):
            # occasional variation: drop or swap one onset in later bars
            pattern = list(cell)
            if bar % 2 == 1 and len(pattern) > 2 and rng.random() < 0.5:
                pattern.pop(rng.randrange(1, len(pattern)))
            for start, dur in pattern:
                strong = start in (0, 2)
                if strong:
                    candidates = sorted(chord_pool, key=lambda m: abs(m - prev))[:3]
                    pitch = rng.choice(candidates)
                else:
                    idx = pool.index(_nearest(pool, prev))
                    step = rng.choice([-2, -1, -1, 1, 1, 2])
                    pitch = pool[max(0, min(len(pool) - 1, idx + step))]
                vel = 96 if start == 0 else (86 if strong else 74 + rng.randint(-6, 6))
                notes.append(
                    {
                        "pitch": pitch,
                        "name": midi_to_name(pitch, flats),
                        "start_beat": round(bar * 4 + start, 4),
                        "duration_beats": dur,
                        "velocity": vel,
                    }
                )
                prev = pitch
            bar += 1
    return {
        "key": key,
        "scale": scale,
        "seed": seed,
        "density": density,
        "total_beats": bar * 4,
        "chords": [c.to_dict() for c in chords],
        "notes": notes,
    }
