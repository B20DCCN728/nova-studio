import { useState } from "react";
import { api, type PitchResult } from "../api";
import { Card, ErrorBox, Field, FileDrop, PitchCurve, Stat } from "../components/ui";

export function VocalPanel() {
  const [result, setResult] = useState<PitchResult | null>(null);
  const [fmin, setFmin] = useState("C2");
  const [fmax, setFmax] = useState("C6");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(file: File) {
    setBusy(true);
    setError(null);
    try {
      setResult((await api.trackPitch(file, fmin, fmax)).pitch);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <Card title="Vocal pitch tracking (pYIN)">
        <p className="muted small">Use an isolated, dry vocal stem. On a full mix the tracker follows whatever is loudest. Rap vocals are often half-spoken, so a low voiced ratio is normal.</p>
        <div className="row">
          <Field label="Lowest note"><input value={fmin} onChange={(e) => setFmin(e.target.value)} /></Field>
          <Field label="Highest note"><input value={fmax} onChange={(e) => setFmax(e.target.value)} /></Field>
        </div>
        <FileDrop accept="audio/*" busy={busy} onFile={run} label="Drop a vocal take (WAV recommended)" />
        <ErrorBox error={error} />
      </Card>
      {result && (
        <Card title="Pitch contour">
          <div className="stats">
            <Stat label="Median note" value={result.median_note ?? "—"} />
            <Stat label="Range (5–95%)" value={result.range ? `${result.range.low_note} – ${result.range.high_note}` : "—"} />
            <Stat label="Span" value={result.range ? `${result.range.semitones} st` : "—"} />
            <Stat label="Avg |cents off|" value={result.mean_abs_cents_off ?? "—"} hint="Average distance from the nearest semitone. Vibrato and slides raise it." />
            <Stat label="Voiced" value={`${Math.round(result.voiced_ratio * 100)}%`} />
          </div>
          <PitchCurve frames={result.frames} />
          {result.note_histogram && (
            <div className="tags wrap">
              {result.note_histogram.map((h) => <span key={h.note} className="tag">{h.note} · {h.frames}</span>)}
            </div>
          )}
          {result.warnings.length > 0 && <ul className="warnings">{result.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
        </Card>
      )}
    </div>
  );
}
