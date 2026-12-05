// Pure, framework-free helpers used by the dashboard. Keep this file free of DOM-only globals
// except inside the explicit canvas drawing helpers.

export const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function freqToMidi(hz: number): number {
  return 69 + 12 * Math.log2(hz / 440);
}

export function midiToName(midi: number): string {
  const m = Math.round(midi);
  return `${NOTE_NAMES[((m % 12) + 12) % 12]}${Math.floor(m / 12) - 1}`;
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/** Scale values so the max absolute value is 1 (returns zeros for silent input). */
export function normalize(values: number[]): number[] {
  const peak = values.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  return peak > 0 ? values.map((v) => v / peak) : values.map(() => 0);
}

/** Bucket a long array into `points` (min, max) pairs. */
export function downsamplePeaks(samples: ArrayLike<number>, points: number): { min: number[]; max: number[] } {
  const n = Math.max(1, Math.min(points, samples.length));
  const min: number[] = [];
  const max: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = Math.floor((i * samples.length) / n);
    const b = Math.max(a + 1, Math.floor(((i + 1) * samples.length) / n));
    let lo = Infinity;
    let hi = -Infinity;
    for (let j = a; j < b; j++) {
      const v = samples[j];
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
    min.push(lo);
    max.push(hi);
  }
  return { min, max };
}

/** Index and label of the strongest chroma bin. */
export function dominantPitchClass(chroma: number[]): { index: number; name: string } {
  let idx = 0;
  chroma.forEach((v, i) => {
    if (v > chroma[idx]) idx = i;
  });
  return { index: idx, name: NOTE_NAMES[idx] };
}

/** Colour for a chroma bin: hue walks the circle of fifths so related keys look related. */
export function chromaColor(pitchClass: number, intensity = 1): string {
  const fifthsPos = (pitchClass * 7) % 12;
  const hue = Math.round((fifthsPos / 12) * 360);
  const light = Math.round(30 + 35 * clamp(intensity, 0, 1));
  return `hsl(${hue} 80% ${light}%)`;
}

export function secondsToClock(s: number): string {
  if (!Number.isFinite(s) || s < 0) return "0:00";
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

export function beatsToSeconds(beats: number, bpm: number): number {
  return (beats * 60) / bpm;
}

export interface Peaks {
  min: number[];
  max: number[];
}

/** Draw a min/max waveform into a 2D canvas context. */
export function drawWaveform(
  ctx: CanvasRenderingContext2D,
  peaks: Peaks,
  width: number,
  height: number,
  color = "#38f2c4",
): void {
  ctx.clearRect(0, 0, width, height);
  const mid = height / 2;
  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.beginPath();
  ctx.moveTo(0, mid);
  ctx.lineTo(width, mid);
  ctx.stroke();
  const n = peaks.max.length;
  if (!n) return;
  const barW = width / n;
  ctx.fillStyle = color;
  for (let i = 0; i < n; i++) {
    const top = mid - clamp(peaks.max[i], -1, 1) * mid;
    const bottom = mid - clamp(peaks.min[i], -1, 1) * mid;
    ctx.fillRect(i * barW, top, Math.max(1, barW - 0.5), Math.max(1, bottom - top));
  }
}
