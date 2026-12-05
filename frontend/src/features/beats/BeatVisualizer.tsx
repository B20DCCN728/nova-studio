import { useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";

/** Vòng phổ phát sáng + dạng sóng, phản ứng theo âm thanh thật của máy beat (AnalyserNode). */
export function BeatVisualizer({ analyser, color, label }: { analyser: AnalyserNode | null; color: string; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    let frame = 0;
    const freq = new Uint8Array(analyser?.frequencyBinCount ?? 1024);
    const wave = new Uint8Array(analyser?.fftSize ?? 2048);

    const draw = (time: number) => {
      const dpr = window.devicePixelRatio || 1;
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (el.width !== w * dpr || el.height !== h * dpr) {
        el.width = w * dpr;
        el.height = h * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const accent2 = getComputedStyle(el).getPropertyValue("--accent-2").trim() || "#2b86c5";

      if (analyser) {
        analyser.getByteFrequencyData(freq);
        analyser.getByteTimeDomainData(wave);
      } else {
        const t = reduced ? 0 : time / 1000; // im lặng: "thở" nhẹ
        for (let i = 0; i < freq.length; i++) freq[i] = 30 + 18 * Math.sin(i / 9 + t * 1.6);
        wave.fill(128);
      }

      const cx = w / 2;
      const cy = h * 0.45;
      const radius = Math.min(w, h) * 0.2;
      let energy = 0;
      for (let i = 0; i < 64; i++) energy += freq[i];
      energy /= 64 * 255;

      const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * (1.3 + energy));
      core.addColorStop(0, `${color}66`);
      core.addColorStop(1, "transparent");
      ctx.fillStyle = core;
      ctx.fillRect(0, 0, w, h);

      const bars = 96;
      ctx.lineCap = "round";
      ctx.shadowBlur = reduced ? 0 : 18;
      for (let i = 0; i < bars; i++) {
        const v = freq[Math.floor((i / bars) * freq.length * 0.7)] / 255;
        const angle = (i / bars) * Math.PI * 2 - Math.PI / 2;
        const r0 = radius * (1 + energy * 0.15);
        const len = 6 + v * radius * 1.1;
        ctx.strokeStyle = i % 2 ? color : accent2;
        ctx.shadowColor = ctx.strokeStyle;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(angle) * r0, cy + Math.sin(angle) * r0);
        ctx.lineTo(cx + Math.cos(angle) * (r0 + len), cy + Math.sin(angle) * (r0 + len));
        ctx.stroke();
      }

      ctx.shadowColor = accent2;
      ctx.strokeStyle = accent2;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < wave.length; i += 4) {
        const x = (i / wave.length) * w;
        const y = h * 0.88 + ((wave[i] - 128) / 128) * h * 0.09;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
      if (!reduced || analyser) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [analyser, color, reduced]);

  return <canvas ref={canvas} role="img" aria-label={label} className="beat-viz" />;
}
