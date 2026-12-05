import pytest

from engine.harmony_engine.theory import (
    build_chord,
    build_progression,
    diatonic_chords,
    midi_to_name,
    name_to_midi,
    parse_note,
    scale_notes,
)


def test_parse_note_variants():
    assert parse_note("C") == 0
    assert parse_note("f#") == 6
    assert parse_note("Gb") == 6
    assert parse_note("B#") == 0
    assert parse_note("Cb") == 11
    with pytest.raises(ValueError):
        parse_note("H")


def test_midi_name_round_trip():
    assert midi_to_name(60) == "C4"
    assert name_to_midi("A4") == 69
    for m in range(21, 109):
        assert name_to_midi(midi_to_name(m)) == m


def test_scale_spelling():
    assert scale_notes("C", "major") == ["C", "D", "E", "F", "G", "A", "B"]
    assert scale_notes("C", "minor") == ["C", "D", "Eb", "F", "G", "Ab", "Bb"]
    assert scale_notes("F#", "minor") == ["F#", "G#", "A", "B", "C#", "D", "E"]


def test_diatonic_sevenths_in_c_major():
    assert [c.symbol for c in diatonic_chords("C", "major", "seventh")] == [
        "Cmaj7",
        "Dm7",
        "Em7",
        "Fmaj7",
        "G7",
        "Am7",
        "Bm7b5",
    ]
    assert [c.roman for c in diatonic_chords("C", "major", "triad")] == [
        "I",
        "ii",
        "iii",
        "IV",
        "V",
        "vi",
        "vii°",
    ]


def test_extended_progression_f_sharp_minor():
    chords = build_progression("F#", "minor", [1, 6, 3, 7], "extended")
    assert [c.symbol for c in chords] == ["F#m9", "Dmaj9", "Amaj9", "E9"]
    for c in chords:
        assert len(c.notes) == 6  # bass + 5 chord tones
        assert c.notes[0] == c.notes[1] - 12


def test_harmonic_minor_dominant():
    v = build_chord("A", "harmonic_minor", 5, "seventh")
    assert v.symbol == "E7"


def test_invalid_inputs():
    with pytest.raises(ValueError):
        build_chord("C", "major", 8)
    with pytest.raises(ValueError):
        build_chord("C", "bebop", 1)
    with pytest.raises(ValueError):
        build_progression("C", "major", [])
