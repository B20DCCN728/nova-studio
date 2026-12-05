import { useEffect, useRef, useState, type ReactNode } from "react";
import { chromaColor, clamp, drawWaveform, midiToName, NOTE_NAMES } from "@music-lab";
import type { Chord, MotifNote, PitchFrame } from "../api";

export function Card({ title, actions, children, className = "" }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <header className="card-head">
          {title && <h3>{title}</h3>}
          {actions && <div className="card-actions">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function ErrorBox({ error }: { error: string | null }) {
  if (!error) return null;
  return <div className="error" role="alert">{error}</div>;
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="stat" title={hint}>
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

export function FileDrop({ accept, onFile, busy, label }: { accept: string; onFile: (f: File) => void; busy?: boolean; label: string }) {
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  return (
    <div
      className={`drop ${over ? "over" : ""} ${busy ? "busy" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const f = e.dataTransfer.files?.[0];
        if (f && !busy) onFile(f);
      }}
      onClick={() => !busy && input.current?.click()}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && input.current?.click()}
    >
      <input
        ref={input}
        type="file"
        accept={accept}
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = "";
        }}
      />
      {busy ? <span className="spinner" /> : <span className="drop-icon">⤓</span>}
      <span>{busy ? "Processing…" : label}</span>
    </div>
  );
}

function useCanvas(draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, deps: unknown[], height = 140) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const render = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth;
      canvas.width = w * dpr;
      canvas.height = height * dpr;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(ctx, w, height);
    };
    render();
    const ro = new ResizeObserver(render);
    ro.observe(canvas);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return <canvas ref={ref} className="viz" style={{ height }} />;
}

export function Waveform({ min, max, beats, duration }: { min: number[]; max: number[]; beats?: number[]; duration?: number }) {
  return useCanvas(
    (ctx, w, h) => {
      drawWaveform(ctx, { min, max }, w, h);
      if (beats && duration) {
        ctx.fillStyle = "rgba(255, 196, 0, 0.35)";
        beats.forEach((t) => ctx.fillRect((t / duration) * w, 0, 1, h));
      }
    },
    [min, max, beats, duration],
  );
}

export function ChromaBars({ values }: { values: number[] }) {
  return useCanvas(
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const peak = Math.max(...values, 1e-9);
      const bw = w / 12;
      values.forEach((v, i) => {
        const r = v / peak;
        const bh = r * (h - 20);
        ctx.fillStyle = chromaColor(i, r);
        ctx.fillRect(i * bw + 3, h - 18 - bh, bw - 6, bh);
        ctx.fillStyle = "#8b949e";
        ctx.font = "11px ui-monospace, monospace";
        ctx.textAlign = "center";
        ctx.fillText(NOTE_NAMES[i], i * bw + bw / 2, h - 4);
      });
    },
    [values],
    150,
  );
}

export function LineCurve({ values, color = "#a371f7" }: { values: number[]; color?: string }) {
  return useCanvas(
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      if (!values.length) return;
      const peak = Math.max(...values, 1e-9);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      values.forEach((v, i) => {
        const x = (i / Math.max(1, values.length - 1)) * w;
        const y = h - (v / peak) * (h - 6) - 3;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    },
    [values, color],
    80,
  );
}

export function PianoRoll({ notes, totalBeats, chords, barsPerChord = 1, playhead }: {
  notes: MotifNote[]; totalBeats: number; chords?: Chord[]; barsPerChord?: number; playhead?: number | null;
}) {
  return useCanvas(
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      if (!notes.length) return;
      const lo = Math.min(...notes.map((n) => n.pitch)) - 2;
      const hi = Math.max(...notes.map((n) => n.pitch)) + 2;
      const rows = hi - lo + 1;
      const rh = (h - 18) / rows;
      const gutter = 36;
      const bw = (w - gutter) / totalBeats;
      for (let p = lo; p <= hi; p++) {
        const y = (hi - p) * rh;
        const black = [1, 3, 6, 8, 10].includes(((p % 12) + 12) % 12);
        ctx.fillStyle = black ? "rgba(255,255,255,0.02)" : "rgba(255,255,255,0.05)";
        ctx.fillRect(gutter, y, w - gutter, rh - 1);
        if (p % 12 === 0 || p === lo + 1 || p === hi - 1) {
          ctx.fillStyle = "#6e7681";
          ctx.font = "10px ui-monospace, monospace";
          ctx.fillText(midiToName(p), 2, y + rh - 2);
        }
      }
      for (let b = 0; b <= totalBeats; b++) {
        ctx.fillStyle = b % 4 === 0 ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.06)";
        ctx.fillRect(gutter + b * bw, 0, 1, h - 18);
      }
      chords?.forEach((c, i) => {
        ctx.fillStyle = "#8b949e";
        ctx.font = "11px ui-monospace, monospace";
        ctx.fillText(c.symbol, gutter + i * barsPerChord * 4 * bw + 4, h - 4);
      });
      notes.forEach((n) => {
        const x = gutter + n.start_beat * bw;
        const y = (hi - n.pitch) * rh;
        ctx.fillStyle = `rgba(56, 242, 196, ${0.45 + (n.velocity / 127) * 0.55})`;
        ctx.fillRect(x + 1, y + 1, Math.max(3, n.duration_beats * bw - 2), Math.max(3, rh - 2));
      });
      if (playhead != null) {
        ctx.fillStyle = "#ffc400";
        ctx.fillRect(gutter + playhead * bw, 0, 2, h - 18);
      }
    },
    [notes, totalBeats, chords, barsPerChord, playhead],
    220,
  );
}

export function PitchCurve({ frames }: { frames: PitchFrame[] }) {
  return useCanvas(
    (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      const voiced = frames.filter((f) => f.voiced && f.midi != null);
      if (!voiced.length) return;
      const lo = Math.floor(Math.min(...voiced.map((f) => f.midi!))) - 1;
      const hi = Math.ceil(Math.max(...voiced.map((f) => f.midi!))) + 1;
      const tMax = frames[frames.length - 1].t || 1;
      const gutter = 36;
      const y = (m: number) => h - 4 - ((m - lo) / Math.max(1, hi - lo)) * (h - 8);
      for (let m = lo; m <= hi; m++) {
        ctx.fillStyle = m % 12 === 0 ? "rgba(255,255,255,0.15)" : "rgba(255,255,255,0.05)";
        ctx.fillRect(gutter, y(m), w - gutter, 1);
        if (hi - lo < 30 || m % 2 === 0) {
          ctx.fillStyle = "#6e7681";
          ctx.font = "10px ui-monospace, monospace";
          ctx.fillText(midiToName(m), 2, y(m) + 3);
        }
      }
      ctx.strokeStyle = "#f778ba";
      ctx.lineWidth = 2;
      ctx.beginPath();
      let pen = false;
      frames.forEach((f) => {
        const x = gutter + (f.t / tMax) * (w - gutter);
        if (f.voiced && f.midi != null) {
          if (!pen) ctx.moveTo(x, y(f.midi));
          else ctx.lineTo(x, y(f.midi));
          pen = true;
        } else pen = false;
      });
      ctx.stroke();
    },
    [frames],
    220,
  );
}

export function Meter({ value, min = -60, max = 0, label }: { value: number; min?: number; max?: number; label: string }) {
  const pct = clamp((value - min) / (max - min), 0, 1) * 100;
  return (
    <div className="meter" title={`${label}: ${value.toFixed(1)} dBFS`}>
      <span className="meter-label">{label}</span>
      <div className="meter-track">
        <div className="meter-fill" style={{ width: `${pct}%` }} />
      </div>
      <span className="meter-value">{value.toFixed(1)}</span>
    </div>
  );
}
