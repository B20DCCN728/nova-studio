"""Regenerate the MIDI guide files for the example project.

Run from the repository root:  cd backend && uv run python ../docs/examples/khong-con-ai-o-lai/make_midi.py
"""
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2] / "backend"))

from engine.harmony_engine.theory import build_progression  # noqa: E402
from engine.melody_engine.motif import generate_motif  # noqa: E402
from engine.midi_engine.export import midi_bytes, notes_to_midi, progression_to_midi  # noqa: E402

cfg = json.loads((HERE / "project.json").read_text(encoding="utf-8"))
prog = cfg["progression"]
out = HERE / "midi"
out.mkdir(exist_ok=True)

# 8 bars: the 4-chord loop twice
chords = build_progression(cfg["key"], cfg["scale"], prog["degrees"] * 2, prog["quality"])
(out / "khong-con-ai-o-lai_chords.mid").write_bytes(
    midi_bytes(progression_to_midi(chords, bpm=cfg["bpm"], bars_per_chord=prog["bars_per_chord"]))
)
motif = generate_motif(cfg["key"], cfg["scale"], prog["degrees"] * 2, 1, "medium", 61, 78, seed=94)
(out / "khong-con-ai-o-lai_motif.mid").write_bytes(midi_bytes(notes_to_midi(motif["notes"], bpm=cfg["bpm"])))
print("Chords:", " - ".join(c.symbol for c in chords))
print("Wrote", *sorted(p.name for p in out.glob("*.mid")))
