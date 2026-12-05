import { useState } from "react";
import { secondsToClock } from "@music-lab";
import { api, type AudioAnalyzeResponse, type Project } from "../api";
import { Card, ChromaBars, ErrorBox, FileDrop, LineCurve, Meter, Stat, Waveform } from "../components/ui";

export function AnalyzePanel({ active, onSaveToProject }: { active: Project | null; onSaveToProject: (patch: Partial<Project>) => Promise<void> }) {
  const [result, setResult] = useState<AudioAnalyzeResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function analyze(file: File) {
    setBusy(true);
    setError(null);
    try {
      setResult(await api.analyzeAudio(file));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const a = result?.analysis;
  return (
    <div className="stack">
      <Card title="Analyze a reference or bounce">
        <FileDrop accept="audio/*,.wav,.mp3,.flac,.ogg,.m4a,.aiff" busy={busy} onFile={analyze} label="Drop a WAV/MP3/FLAC here or click to choose (only tracks you have the right to use)" />
        <ErrorBox error={error} />
      </Card>
      {a && result && (
        <>
          <Card
            title={result.filename}
            actions={
              <>
                {result.file_id && <audio controls src={api.audioUrl(result.file_id)} className="player" />}
                {active && (
                  <button
                    className="ghost"
                    onClick={() =>
                      onSaveToProject({
                        bpm: a.tempo_bpm ?? active.bpm,
                        key: a.key.key ?? active.key,
                        scale: (a.key.mode as Project["scale"]) ?? active.scale,
                        data: { ...(active.data ?? {}), last_analysis: { file: result.filename, file_id: result.file_id, tempo: a.tempo_bpm, key: a.key.label, levels: a.levels } },
                      })
                    }
                  >
                    Save BPM/key to “{active.name}”
                  </button>
                )}
              </>
            }
          >
            <div className="stats">
              <Stat label="Duration" value={secondsToClock(a.duration_seconds)} />
              <Stat label="Tempo (est.)" value={a.tempo_bpm ? `${a.tempo_bpm.toFixed(1)} BPM` : "—"} hint={a.tempo_alternatives?.length ? `Half/double: ${a.tempo_alternatives.join(" / ")}` : undefined} />
              <Stat label="Key (est.)" value={a.key.label} hint={a.key.candidates.map((c) => `${c.label} r=${c.correlation}`).join("\n")} />
              <Stat label="Key confidence" value={a.key.confidence.toFixed(2)} />
              <Stat label="Beats" value={a.beat_count} />
              <Stat label="Centroid" value={a.spectral_centroid_hz ? `${Math.round(a.spectral_centroid_hz)} Hz` : "—"} />
            </div>
            <Waveform min={a.waveform.min} max={a.waveform.max} beats={a.beat_times} duration={a.duration_seconds} />
            {a.warnings.length > 0 && (
              <ul className="warnings">{a.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
            )}
          </Card>
          <div className="grid two">
            <Card title="Chroma (pitch-class energy)">
              <ChromaBars values={a.chroma_mean} />
              <p className="muted small">Alternatives: {a.key.candidates.slice(1).map((c) => c.label).join(", ")}</p>
            </Card>
            <Card title="Levels (sample dBFS, not LUFS)">
              <Meter label="Peak" value={a.levels.peak_dbfs} />
              <Meter label="RMS" value={a.levels.rms_dbfs} />
              <div className="stats compact">
                <Stat label="Crest" value={`${a.levels.crest_factor_db.toFixed(1)} dB`} />
                <Stat label="Clipped" value={`${(a.levels.clipping_ratio * 100).toFixed(3)}%`} />
              </div>
              <span className="muted small">RMS envelope</span>
              <LineCurve values={a.rms.curve} />
            </Card>
          </div>
          <Card title="MFCC summary (timbre fingerprint)">
            <div className="mfcc">
              {a.mfcc_mean.map((v, i) => (
                <div key={i} className="mfcc-cell" title={`MFCC ${i}: ${v}`}>
                  <span>{i}</span>
                  <strong>{v.toFixed(1)}</strong>
                </div>
              ))}
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
