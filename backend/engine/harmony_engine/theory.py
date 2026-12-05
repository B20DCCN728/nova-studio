"""Scale and chord theory helpers.

Everything here is deterministic and dependency-free so it can be unit tested
and reused by the MIDI, melody and API layers.
"""

from __future__ import annotations

from dataclasses import dataclass, field

NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
FLAT_NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"]

_ENHARMONIC = {
    "CB": 11,
    "B#": 0,
    "E#": 5,
    "FB": 4,
    "DB": 1,
    "EB": 3,
    "GB": 6,
    "AB": 8,
    "BB": 10,
}

SCALES: dict[str, list[int]] = {
    "major": [0, 2, 4, 5, 7, 9, 11],
    "minor": [0, 2, 3, 5, 7, 8, 10],
    "harmonic_minor": [0, 2, 3, 5, 7, 8, 11],
    "melodic_minor": [0, 2, 3, 5, 7, 9, 11],
    "dorian": [0, 2, 3, 5, 7, 9, 10],
    "phrygian": [0, 1, 3, 5, 7, 8, 10],
    "lydian": [0, 2, 4, 6, 7, 9, 11],
    "mixolydian": [0, 2, 4, 5, 7, 9, 10],
    "locrian": [0, 1, 3, 5, 6, 8, 10],
}

QUALITIES = ("triad", "seventh", "extended")

_TRIAD_NAMES: dict[tuple[int, ...], str] = {
    (4, 7): "",
    (3, 7): "m",
    (3, 6): "dim",
    (4, 8): "aug",
    (2, 7): "sus2",
    (5, 7): "sus4",
}
_SEVENTH_NAMES: dict[tuple[int, ...], str] = {
    (4, 7, 11): "maj7",
    (4, 7, 10): "7",
    (3, 7, 10): "m7",
    (3, 6, 10): "m7b5",
    (3, 6, 9): "dim7",
    (3, 7, 11): "mMaj7",
    (4, 8, 11): "maj7#5",
    (4, 8, 10): "7#5",
}
_ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII"]


def parse_note(name: str) -> int:
    """Return the pitch class (0-11) of a note name such as ``F#``, ``Bb`` or ``c``."""
    if not name or not isinstance(name, str):
        raise ValueError("note name is required")
    raw = name.strip().replace("♯", "#").replace("♭", "b")
    letter = raw[0].upper()
    accidental = raw[1:]
    key = letter + accidental.upper()
    if key in _ENHARMONIC:
        return _ENHARMONIC[key]
    if letter not in "CDEFGAB" or accidental not in ("", "#", "b"):
        raise ValueError(f"unknown note name: {name!r}")
    pc = NOTE_NAMES.index(letter)
    if accidental == "#":
        pc += 1
    elif accidental == "b":
        pc -= 1
    return pc % 12


_MODE_OFFSET = {
    "major": 0,
    "dorian": 2,
    "phrygian": 4,
    "lydian": 5,
    "mixolydian": 7,
    "minor": 9,
    "harmonic_minor": 9,
    "melodic_minor": 9,
    "locrian": 11,
}
_FLAT_MAJOR_TONICS = {5, 10, 3, 8, 1, 6}  # F Bb Eb Ab Db Gb


def prefers_flats(key: str, scale: str = "major") -> bool:
    """True when the key signature is conventionally written with flats."""
    k = key.strip()
    if len(k) > 1 and k[1] in ("b", "♭"):
        return True
    if len(k) > 1 and k[1] in ("#", "♯"):
        return False
    parent = (parse_note(k) - _MODE_OFFSET.get(scale, 0)) % 12
    return parent in _FLAT_MAJOR_TONICS


def pc_name(pc: int, flats: bool = False) -> str:
    return (FLAT_NAMES if flats else NOTE_NAMES)[pc % 12]


def midi_to_name(midi: int, flats: bool = False) -> str:
    """MIDI note number to scientific pitch name (60 -> C4)."""
    return f"{pc_name(midi % 12, flats)}{midi // 12 - 1}"


def name_to_midi(name: str) -> int:
    """Scientific pitch name to MIDI number (``A4`` -> 69)."""
    i = len(name)
    while i > 0 and (name[i - 1].isdigit() or name[i - 1] == "-"):
        i -= 1
    note, octave = name[:i], name[i:]
    if not octave:
        raise ValueError(f"missing octave in {name!r}")
    return parse_note(note) + (int(octave) + 1) * 12


def scale_pitch_classes(key: str, scale: str = "major") -> list[int]:
    if scale not in SCALES:
        raise ValueError(f"unknown scale {scale!r}; choose from {sorted(SCALES)}")
    root = parse_note(key)
    return [(root + step) % 12 for step in SCALES[scale]]


def scale_notes(key: str, scale: str = "major") -> list[str]:
    flats = prefers_flats(key, scale)
    return [pc_name(pc, flats) for pc in scale_pitch_classes(key, scale)]


def chord_symbol(root_pc: int, intervals: tuple[int, ...], flats: bool = False) -> str:
    """Name a chord from its root pitch class and the intervals above the root."""
    root = pc_name(root_pc, flats)
    base = (
        tuple(i % 12 for i in intervals[:3])
        if len(intervals) >= 3
        else tuple(i % 12 for i in intervals[:2])
    )
    if len(intervals) >= 3 and base in _SEVENTH_NAMES:
        name = root + _SEVENTH_NAMES[base]
    elif tuple(i % 12 for i in intervals[:2]) in _TRIAD_NAMES:
        name = root + _TRIAD_NAMES[tuple(i % 12 for i in intervals[:2])]
        if len(intervals) >= 3:
            name += f"(+{intervals[2]})"
    else:
        name = root + "(" + ",".join(str(i) for i in intervals) + ")"
    if len(intervals) >= 4:
        ninth = intervals[3] % 12
        nine_names = {"maj7": "maj9", "m7": "m9", "7": "9", "mMaj7": "mMaj9", "m7b5": "m9b5"}
        quality = name[len(root) :]
        if ninth == 2 and quality in nine_names:
            name = root + nine_names[quality]
        else:
            name += {2: "(9)", 1: "(b9)", 3: "(#9)"}.get(ninth, f"(+{intervals[3]})")
    return name


def roman_numeral(degree: int, intervals: tuple[int, ...]) -> str:
    numeral = _ROMAN[(degree - 1) % 7]
    third = intervals[0] % 12 if intervals else 4
    fifth = intervals[1] % 12 if len(intervals) > 1 else 7
    if third == 3:
        numeral = numeral.lower()
    if fifth == 6:
        numeral += "°"
    elif fifth == 8:
        numeral += "+"
    if len(intervals) >= 4:
        numeral += "9"
    elif len(intervals) >= 3:
        numeral += "7"
    return numeral


@dataclass
class Chord:
    degree: int
    roman: str
    symbol: str
    root_pc: int
    intervals: tuple[int, ...]
    notes: list[int] = field(default_factory=list)  # voiced MIDI notes (bass first)
    note_names: list[str] = field(default_factory=list)

    def to_dict(self) -> dict:
        return {
            "degree": self.degree,
            "roman": self.roman,
            "symbol": self.symbol,
            "root": NOTE_NAMES[self.root_pc],
            "intervals": list(self.intervals),
            "notes": self.notes,
            "note_names": self.note_names,
        }


def build_chord(
    key: str, scale: str, degree: int, quality: str = "triad", octave: int = 4
) -> Chord:
    """Stack diatonic thirds on a scale degree (1-7)."""
    if quality not in QUALITIES:
        raise ValueError(f"quality must be one of {QUALITIES}")
    if not 1 <= degree <= 7:
        raise ValueError("degree must be between 1 and 7")
    steps = SCALES.get(scale)
    if steps is None:
        raise ValueError(f"unknown scale {scale!r}")
    root_key = parse_note(key)
    n_tones = {"triad": 3, "seventh": 4, "extended": 5}[quality]
    idx0 = degree - 1
    semis = []
    for k in range(n_tones):
        idx = idx0 + 2 * k
        semis.append(steps[idx % 7] + 12 * (idx // 7))
    rel = [s - semis[0] for s in semis]
    intervals = tuple(rel[1:])
    root_pc = (root_key + semis[0]) % 12
    flats = prefers_flats(key, scale)

    # Simple voicing: bass root an octave below, chord tones close above middle register.
    base = 12 * (octave + 1) + root_pc
    if base > 12 * (octave + 1) + 6:  # keep roots of the upper voicing around C4..F#4
        base -= 12
    upper = [base + r for r in rel]
    bass = base - 12
    notes = [bass] + upper
    return Chord(
        degree=degree,
        roman=roman_numeral(degree, intervals),
        symbol=chord_symbol(root_pc, intervals, flats),
        root_pc=root_pc,
        intervals=intervals,
        notes=notes,
        note_names=[midi_to_name(n, flats) for n in notes],
    )


def build_progression(
    key: str, scale: str, degrees: list[int], quality: str = "triad", octave: int = 4
) -> list[Chord]:
    if not degrees:
        raise ValueError("degrees must not be empty")
    if len(degrees) > 64:
        raise ValueError("at most 64 chords per progression")
    return [build_chord(key, scale, d, quality, octave) for d in degrees]


def diatonic_chords(key: str, scale: str = "major", quality: str = "triad") -> list[Chord]:
    return [build_chord(key, scale, d, quality) for d in range(1, 8)]
