// Tiny Web Audio preview synth so chords and motifs can be auditioned without a DAW.
import { midiToFreq } from "@music-lab";

export interface ScheduledNote {
  pitch: number;
  startSec: number;
  durSec: number;
  velocity?: number;
  type?: OscillatorType;
}

let ctx: AudioContext | null = null;
let active: { stop: () => void } | null = null;

function context(): AudioContext {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

export function stopPlayback() {
  active?.stop();
  active = null;
}

/** Plays notes; resolves when finished or stopped. */
export function playNotes(notes: ScheduledNote[], onEnd?: () => void): void {
  stopPlayback();
  const ac = context();
  const master = ac.createGain();
  master.gain.value = 0.18;
  const filter = ac.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 3200;
  filter.connect(master);
  master.connect(ac.destination);
  const t0 = ac.currentTime + 0.05;
  const oscs: OscillatorNode[] = [];
  let end = 0;
  for (const n of notes) {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = n.type ?? "triangle";
    osc.frequency.value = midiToFreq(n.pitch);
    const v = ((n.velocity ?? 90) / 127) * 0.6;
    const s = t0 + n.startSec;
    const e = s + Math.max(0.05, n.durSec);
    g.gain.setValueAtTime(0, s);
    g.gain.linearRampToValueAtTime(v, s + 0.015);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, v * 0.5), s + Math.min(0.4, (e - s) * 0.6));
    g.gain.linearRampToValueAtTime(0, e);
    osc.connect(g);
    g.connect(filter);
    osc.start(s);
    osc.stop(e + 0.05);
    oscs.push(osc);
    end = Math.max(end, e);
  }
  const timer = window.setTimeout(() => {
    active = null;
    onEnd?.();
  }, (end - ac.currentTime + 0.1) * 1000);
  active = {
    stop: () => {
      window.clearTimeout(timer);
      oscs.forEach((o) => {
        try {
          o.stop();
        } catch {
          /* already stopped */
        }
      });
      master.disconnect();
      onEnd?.();
    },
  };
}
