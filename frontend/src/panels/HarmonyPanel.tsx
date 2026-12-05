import { useEffect, useState } from "react";
import { beatsToSeconds } from "@music-lab";
import { api, downloadBlob, KEYS, SCALES, type MotifResponse, type Project, type ProgressionRequest, type ProgressionResponse, type Quality, type ScaleName } from "../api";
import { Card, ErrorBox, Field, PianoRoll } from "../components/ui";
import { playNotes, stopPlayback, type ScheduledNote } from "../synth";

const PRESETS: { label: string; degrees: number[] }[] = [
  { label: "i–VI–III–VII (sad rap)", degrees: [1, 6, 3, 7] },
  { label: "i–iv–v–i", degrees: [1, 4, 5, 1] },
  { label: "I–V–vi–IV (pop)", degrees: [1, 5, 6, 4] },
  { label: "vi–IV–I–V", degrees: [6, 4, 1, 5] },
  { label: "ii–V–I", degrees: [2, 5, 1] },
  { label: "i–VII–VI–VII", degrees: [1, 7, 6, 7] },
];

export function HarmonyPanel({ active, onSaveToProject }: { active: Project | null; onSaveToProject: (patch: Partial<Project>) => Promise<void> }) {
  const [req, setReq] = useState<ProgressionRequest>({
    key: active?.key ?? "F#", scale: active?.scale ?? "minor", degrees: [1, 6, 3, 7], quality: "seventh", bpm: active?.bpm ?? 94, bars_per_chord: 1, include_bass: true,
  });
  const [degreesText, setDegreesText] = useState("1 6 3 7");
  const [prog, setProg] = useState<ProgressionResponse | null>(null);
  const [motif, setMotif] = useState<MotifResponse | null>(null);
  const [density, setDensity] = useState<"sparse" | "medium" | "busy">("medium");
  const [seed, setSeed] = useState(7);
  const [playing, setPlaying] = useState<"chords" | "motif" | "both" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (active) setReq((r) => ({ ...r, key: active.key ?? r.key, scale: active.scale ?? r.scale, bpm: active.bpm ?? r.bpm }));
  }, [active?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const t = setTimeout(() => {
      api.progression(req).then((p) => { setProg(p); setError(null); }).catch((e: Error) => setError(e.message));
    }, 200);
    return () => clearTimeout(t);
  }, [req]);

  useEffect(() => () => stopPlayback(), []);

  const set = <K extends keyof ProgressionRequest>(k: K, v: ProgressionRequest[K]) => setReq((r) => ({ ...r, [k]: v }));

  function parseDegrees(text: string) {
    setDegreesText(text);
    const d = text.split(/[\s,–-]+/).map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 7);
    if (d.length) set("degrees", d);
  }

  const motifReq = () => ({ key: req.key, scale: req.scale, degrees: req.degrees, bars_per_chord: Math.max(1, Math.round(req.bars_per_chord)), density, low: 60, high: 79, seed, bpm: req.bpm });

  async function genMotif(nextSeed = seed) {
    try {
      setSeed(nextSeed);
      setMotif(await api.motif({ ...motifReq(), seed: nextSeed }));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function chordNotes(): ScheduledNote[] {
    if (!prog) return [];
    const chordBeats = req.bars_per_chord * 4;
    return prog.chords.flatMap((c, i) =>
      c.notes.map((p, j) => ({
        pitch: j === 0 ? p - 12 : p,
        startSec: beatsToSeconds(i * chordBeats, req.bpm),
        durSec: beatsToSeconds(chordBeats, req.bpm) * 0.95,
        velocity: j === 0 ? 100 : 70,
        type: (j === 0 ? "sine" : "triangle") as OscillatorType,
      })),
    );
  }
  function motifNotes(): ScheduledNote[] {
    if (!motif) return [];
    return motif.notes.map((n) => ({ pitch: n.pitch, startSec: beatsToSeconds(n.start_beat, req.bpm), durSec: beatsToSeconds(n.duration_beats, req.bpm) * 0.9, velocity: n.velocity, type: "square" as OscillatorType }));
  }
  function play(what: "chords" | "motif" | "both") {
    if (playing) {
      stopPlayback();
      setPlaying(null);
      return;
    }
    const notes = what === "chords" ? chordNotes() : what === "motif" ? motifNotes() : [...chordNotes(), ...motifNotes()];
    setPlaying(what);
    playNotes(notes, () => setPlaying(null));
  }

  async function exportMidi() {
    try {
      downloadBlob(await api.progressionMidi(req), `progression_${req.key.replace("#", "s")}_${req.scale}_${Math.round(req.bpm)}.mid`);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function exportMotif() {
    try {
      downloadBlob(await api.motifMidi(motifReq()), `motif_${req.key.replace("#", "s")}_${req.scale}_seed${seed}.mid`);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="stack">
      <Card title="Chord progression">
        <div className="form">
          <div className="row">
            <Field label="Key"><select value={req.key} onChange={(e) => set("key", e.target.value)}>{KEYS.map((k) => <option key={k}>{k}</option>)}</select></Field>
            <Field label="Scale"><select value={req.scale} onChange={(e) => set("scale", e.target.value as ScaleName)}>{SCALES.map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}</select></Field>
            <Field label="Chord size">
              <select value={req.quality} onChange={(e) => set("quality", e.target.value as Quality)}>
                <option value="triad">Triad</option>
                <option value="seventh">7th</option>
                <option value="extended">9th (extended)</option>
              </select>
            </Field>
            <Field label="BPM"><input type="number" min={30} max={300} value={req.bpm} onChange={(e) => set("bpm", Number(e.target.value) || 90)} /></Field>
            <Field label="Bars / chord"><input type="number" min={0.5} max={16} step={0.5} value={req.bars_per_chord} onChange={(e) => set("bars_per_chord", Number(e.target.value) || 1)} /></Field>
          </div>
          <div className="row">
            <Field label="Scale degrees (1–7)"><input value={degreesText} onChange={(e) => parseDegrees(e.target.value)} /></Field>
            <Field label="Presets">
              <select value="" onChange={(e) => { const p = PRESETS[Number(e.target.value)]; if (p) parseDegrees(p.degrees.join(" ")); }}>
                <option value="">Choose…</option>
                {PRESETS.map((p, i) => <option key={p.label} value={i}>{p.label}</option>)}
              </select>
            </Field>
          </div>
        </div>
        <ErrorBox error={error} />
        {prog && (
          <>
            <p className="muted small">Scale: {prog.scale_notes.join(" ")} · {prog.duration_seconds.toFixed(1)} s loop</p>
            <div className="chords">
              {prog.chords.map((c, i) => (
                <div key={i} className="chord">
                  <span className="roman">{c.roman}</span>
                  <strong>{c.symbol}</strong>
                  <span className="muted small">{c.note_names.slice(1).join(" ")}</span>
                </div>
              ))}
            </div>
            <div className="row end">
              {active && (
                <button className="ghost" onClick={() => onSaveToProject({ key: req.key, scale: req.scale, bpm: req.bpm, data: { ...(active.data ?? {}), progression: { ...req, symbols: prog.chords.map((c) => c.symbol) } } })}>
                  Save to “{active.name}”
                </button>
              )}
              <button onClick={() => play("chords")}>{playing === "chords" ? "■ Stop" : "▶ Preview"}</button>
              <button className="primary" onClick={exportMidi}>Export MIDI</button>
            </div>
          </>
        )}
      </Card>

      <Card
        title="Motif idea (rule-based, seeded)"
        actions={
          <>
            <select value={density} onChange={(e) => setDensity(e.target.value as typeof density)}>
              <option value="sparse">Sparse</option>
              <option value="medium">Medium</option>
              <option value="busy">Busy</option>
            </select>
            <button onClick={() => genMotif(seed)}>Generate</button>
            <button className="ghost" onClick={() => genMotif(Math.floor(Math.random() * 100000))}>🎲 New seed</button>
          </>
        }
      >
        {!motif && <p className="muted">Generate a motif over the progression above: chord tones on strong beats, stepwise scale motion in between.</p>}
        {motif && (
          <>
            <PianoRoll notes={motif.notes} totalBeats={motif.total_beats} chords={motif.chords} barsPerChord={Math.max(1, Math.round(req.bars_per_chord))} />
            <p className="muted small">Seed {motif.seed} · {motif.notes.length} notes · {motif.notes.map((n) => n.name).slice(0, 16).join(" ")}{motif.notes.length > 16 ? " …" : ""}</p>
            <div className="row end">
              <button onClick={() => play("motif")}>{playing === "motif" ? "■ Stop" : "▶ Motif"}</button>
              <button onClick={() => play("both")}>{playing === "both" ? "■ Stop" : "▶ Motif + chords"}</button>
              <button className="primary" onClick={exportMotif}>Export motif MIDI</button>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
