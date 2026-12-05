import { useEffect, useRef } from "react";

import { useReducedMotion } from "../../motion/useReducedMotion";

interface VisualizerProps {
  analyser: AnalyserNode | null;
  /** Biến CSS màu chủ đạo, vd. "--nova-genre-phonk". */
  colorVar: string;
  label: string;
}

/** Vòng phổ tần phát sáng + dạng sóng, phản ứng theo âm thanh thật từ AnalyserNode. */
export function Visualizer({ analyser, colorVar, label }: VisualizerProps) {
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
      const styles = getComputedStyle(el);
      const color = styles.getPropertyValue(colorVar).trim() || "#c084fc";
      const accent2 = styles.getPropertyValue("--nova-accent-2").trim() || "#22d3ee";
      const glow = parseFloat(styles.getPropertyValue("--nova-glow-strength")) || 1;

      if (analyser) {
        analyser.getByteFrequencyData(freq);
        analyser.getByteTimeDomainData(wave);
      } else {
        // Khi im lặng: "thở" nhẹ để màn hình không chết.
        const t = reduced ? 0 : time / 1000;
        for (let i = 0; i < freq.length; i++) freq[i] = 30 + 18 * Math.sin(i / 9 + t * 1.6);
        wave.fill(128);
      }

      const cx = w / 2;
      const cy = h / 2;
      const radius = Math.min(w, h) * 0.22;
      const bars = 96;
      let energy = 0;
      for (let i = 0; i < 64; i++) energy += freq[i];
      energy /= 64 * 255;

      // Lõi phát sáng theo năng lượng tần thấp (kick/808).
      const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * (1.2 + energy));
      core.addColorStop(0, `${color}55`);
      core.addColorStop(1, "transparent");
      ctx.fillStyle = core;
      ctx.fillRect(0, 0, w, h);

      ctx.lineCap = "round";
      ctx.shadowBlur = 18 * glow;
      for (let i = 0; i < bars; i++) {
        const v = freq[Math.floor((i / bars) * freq.length * 0.7)] / 255;
        const angle = (i / bars) * Math.PI * 2 - Math.PI / 2;
        const len = 6 + v * radius * 1.1;
        const r0 = radius * (1 + energy * 0.15);
        ctx.strokeStyle = i % 2 ? color : accent2;
        ctx.shadowColor = ctx.strokeStyle;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(angle) * r0, cy + Math.sin(angle) * r0);
        ctx.lineTo(cx + Math.cos(angle) * (r0 + len), cy + Math.sin(angle) * (r0 + len));
        ctx.stroke();
      }

      // Dạng sóng chạy ngang.
      ctx.shadowColor = accent2;
      ctx.strokeStyle = accent2;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < wave.length; i += 4) {
        const x = (i / wave.length) * w;
        const y = h * 0.86 + ((wave[i] - 128) / 128) * h * 0.1;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      if (!reduced || analyser) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [analyser, colorVar, reduced]);

  return <canvas ref={canvas} role="img" aria-label={label} className="block h-full min-h-56 w-full" />;
}
