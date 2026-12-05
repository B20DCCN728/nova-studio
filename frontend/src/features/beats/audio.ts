import { STEPS, swungStep, type Pattern } from "./presets";

/**
 * Máy nhịp tổng hợp bằng Web Audio (không cần file mẫu): kick, snare, hi-hat, 808.
 * Lập lịch "nhìn trước" 100 ms để nhịp chính xác dù luồng chính bận.
 */
export class BeatEngine {
  bpm = 120;
  swing = 0;
  rootHz = 55;
  volume = 0.8;
  pattern: Pattern;
  onStep: (step: number) => void = () => {};

  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private analyserNode: AnalyserNode | null = null;
  private timer: ReturnType<typeof setInterval> | undefined;
  private nextTime = 0;
  private step = 0;

  constructor(pattern: Pattern) {
    this.pattern = pattern;
  }

  get playing(): boolean {
    return this.timer !== undefined;
  }

  get analyser(): AnalyserNode | null {
    return this.analyserNode;
  }

  setVolume(volume: number) {
    this.volume = volume;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.02);
  }

  async start() {
    if (this.playing) return;
    if (!this.ctx) {
      const ctx = new AudioContext();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.volume;
      const comp = ctx.createDynamicsCompressor();
      this.analyserNode = ctx.createAnalyser();
      this.analyserNode.fftSize = 2048;
      this.analyserNode.smoothingTimeConstant = 0.8;
      this.master.connect(comp).connect(this.analyserNode).connect(ctx.destination);
      const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.noise = buffer;
    }
    await this.ctx.resume();
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.05;
    this.timer = setInterval(() => this.tick(), 25);
  }

  stop() {
    clearInterval(this.timer);
    this.timer = undefined;
    this.onStep(-1);
  }

  async dispose() {
    this.stop();
    await this.ctx?.close();
    this.ctx = null;
  }

  /** Nghe thử một nhạc cụ (khi bấm vào ô). */
  preview(track: keyof Pattern) {
    if (!this.ctx) return;
    this.trigger(track, this.ctx.currentTime);
  }

  private tick() {
    const ctx = this.ctx;
    if (!ctx) return;
    while (this.nextTime < ctx.currentTime + 0.1) {
      const step = this.step;
      for (const track of Object.keys(this.pattern) as (keyof Pattern)[]) {
        if (this.pattern[track][step]) this.trigger(track, this.nextTime);
      }
      const delay = Math.max(0, (this.nextTime - ctx.currentTime) * 1000);
      setTimeout(() => this.playing && this.onStep(step), delay);
      this.nextTime += swungStep(this.bpm, this.swing, step);
      this.step = (step + 1) % STEPS;
    }
  }

  private trigger(track: keyof Pattern, t: number) {
    if (track === "kick") this.kick(t);
    else if (track === "snare") this.snare(t);
    else if (track === "hat") this.hat(t);
    else this.bass(t);
  }

  private env(t: number, peak: number, decay: number): GainNode {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.setValueAtTime(peak, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + decay);
    g.connect(this.master!);
    return g;
  }

  private kick(t: number) {
    const osc = this.ctx!.createOscillator();
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    osc.connect(this.env(t, 1, 0.4));
    osc.start(t);
    osc.stop(t + 0.45);
  }

  private noiseHit(t: number, type: BiquadFilterType, freq: number, peak: number, decay: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    src.connect(filter).connect(this.env(t, peak, decay));
    src.start(t);
    src.stop(t + decay + 0.05);
  }

  private snare(t: number) {
    this.noiseHit(t, "highpass", 1200, 0.55, 0.18);
    const tone = this.ctx!.createOscillator();
    tone.type = "triangle";
    tone.frequency.value = 190;
    tone.connect(this.env(t, 0.35, 0.09));
    tone.start(t);
    tone.stop(t + 0.12);
  }

  private hat(t: number) {
    this.noiseHit(t, "highpass", 7500, 0.22, 0.045);
  }

  private bass(t: number) {
    const osc = this.ctx!.createOscillator();
    osc.frequency.setValueAtTime(this.rootHz * 2.2, t);
    osc.frequency.exponentialRampToValueAtTime(this.rootHz, t + 0.06);
    const shaper = this.ctx!.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i / 128) - 1;
      curve[i] = Math.tanh(2.5 * x);
    }
    shaper.curve = curve;
    osc.connect(shaper).connect(this.env(t, 0.55, 0.7));
    osc.start(t);
    osc.stop(t + 0.75);
  }
}
