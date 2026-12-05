import { AnimatePresence, animate, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { secondsToClock } from "@music-lab";
import { api, LICENSES, type ImageKind, type LicenseId, type Peaks, type Project, type Track } from "../api";
import { qk, trackVisual, useImages, useInvalidate, useProjects, useProjectVisual, useQueueBuilder, useTracks, type Visual } from "../lib/data";
import { getAnalyser, getAudio, usePlayer } from "../store/player";
import { useUi } from "../store/ui";

/* ------------------------------------------------------------------ cover */

export function Cover({ visual, alt, className = "", layoutId, rounded = 14 }: { visual: Visual; alt: string; className?: string; layoutId?: string; rounded?: number }) {
  const [loaded, setLoaded] = useState(visual.generated);
  return (
    <motion.div layoutId={layoutId} className={`cover ${className}`} style={{ borderRadius: rounded, backgroundImage: visual.blur ? `url("${visual.blur}")` : undefined, backgroundColor: visual.dominant }}>
      <img src={visual.url} alt={alt} loading="lazy" decoding="async" onLoad={() => setLoaded(true)} style={{ opacity: loaded ? 1 : 0 }} draggable={false} />
    </motion.div>
  );
}

/* ------------------------------------------------------------------ play button */

export function PlayButton({ playing, onClick, size = 48, label }: { playing: boolean; onClick: () => void; size?: number; label?: string }) {
  return (
    <motion.button
      className="play-btn"
      style={{ width: size, height: size }}
      whileHover={{ scale: 1.06 }}
      whileTap={{ scale: 0.92 }}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onClick();
      }}
      aria-label={label ?? (playing ? "Pause" : "Play")}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.svg key={playing ? "pause" : "play"} viewBox="0 0 24 24" width={size * 0.42} height={size * 0.42}
          initial={{ scale: 0.4, opacity: 0, rotate: -30 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} exit={{ scale: 0.4, opacity: 0, rotate: 30 }} transition={{ duration: 0.16 }}>
          {playing ? <path d="M6 4h4v16H6zM14 4h4v16h-4z" fill="currentColor" /> : <path d="M7 4.5v15l13-7.5z" fill="currentColor" />}
        </motion.svg>
      </AnimatePresence>
    </motion.button>
  );
}

/* ------------------------------------------------------------------ crypto-style number ticker */

export function NumberTicker({ value, decimals = 0, suffix = "" }: { value: number | null | undefined; decimals?: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef<number | null>(null);
  const reduce = useReducedMotion();
  const [dir, setDir] = useState<"up" | "down" | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || value == null) return;
    const from = prev.current ?? value;
    if (prev.current != null && value !== prev.current) {
      setDir(value > prev.current ? "up" : "down");
      const t = setTimeout(() => setDir(null), 900);
      prev.current = value;
      if (reduce) {
        el.textContent = value.toFixed(decimals) + suffix;
        return () => clearTimeout(t);
      }
      const c = animate(from, value, { duration: 0.8, ease: [0.16, 1, 0.3, 1], onUpdate: (v) => (el.textContent = v.toFixed(decimals) + suffix) });
      return () => {
        c.stop();
        clearTimeout(t);
      };
    }
    prev.current = value;
    el.textContent = value.toFixed(decimals) + suffix;
  }, [value, decimals, suffix, reduce]);
  return <span ref={ref} className={`ticker-num ${dir ?? ""}`}>{value == null ? "—" : value.toFixed(decimals) + suffix}</span>;
}

/* ------------------------------------------------------------------ waveform seek bar (precomputed peaks) */

const peaksCache = new Map<string, Promise<Peaks>>();
function loadPeaks(id: string, level: number) {
  const k = `${id}:${level}`;
  if (!peaksCache.has(k)) peaksCache.set(k, api.peaks(id, level).catch((e) => { peaksCache.delete(k); throw e; }));
  return peaksCache.get(k)!;
}

export function WaveformSeek({ track, height = 56, level = 1024, interactive = true }: { track: Track; height?: number; level?: number; interactive?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [peaks, setPeaks] = useState<Peaks | null>(null);
  const current = usePlayer((s) => s.current());
  const seek = usePlayer((s) => s.seek);
  const playQueue = usePlayer((s) => s.playQueue);
  const build = useQueueBuilder();
  const isCurrent = current?.track.id === track.id;
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    if (track.status !== "ready") return;
    let alive = true;
    loadPeaks(track.id, level).then((p) => alive && setPeaks(p)).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [track.id, track.status, level]);

  useEffect(() => {
    const c = canvas.current;
    if (!c || !peaks) return;
    let raf = 0;
    const styles = getComputedStyle(document.documentElement);
    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = c.clientWidth;
      if (c.width !== Math.round(w * dpr)) {
        c.width = Math.round(w * dpr);
        c.height = Math.round(height * dpr);
      }
      const g = c.getContext("2d");
      if (!g) return;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, height);
      const audio = getAudio();
      const dur = (isCurrent && audio.duration) || track.duration_seconds || 1;
      const progress = isCurrent ? audio.currentTime / dur : 0;
      const bars = Math.max(40, Math.floor(w / 3));
      const step = peaks.max.length / bars;
      const accent = styles.getPropertyValue("--dyn").trim() || "#ff3cac";
      const mid = height / 2;
      for (let i = 0; i < bars; i++) {
        let hi = 0;
        let lo = 0;
        const a = Math.floor(i * step);
        const b = Math.max(a + 1, Math.floor((i + 1) * step));
        for (let j = a; j < b; j++) {
          hi = Math.max(hi, peaks.max[j]);
          lo = Math.min(lo, peaks.min[j]);
        }
        const amp = Math.max(0.04, Math.min(1, (hi - lo) / 2));
        const x = (i / bars) * w;
        const played = i / bars < progress;
        const hovered = hover != null && i / bars < hover;
        g.fillStyle = played ? accent : hovered ? "rgba(255,255,255,0.45)" : "rgba(255,255,255,0.3)";
        const bh = amp * (height - 4);
        g.beginPath();
        g.roundRect(x, mid - bh / 2, Math.max(1.5, w / bars - 1.2), bh, 2);
        g.fill();
      }
      if (isCurrent) raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [peaks, isCurrent, height, track.duration_seconds, hover]);

  if (track.status === "processing") return <div className="wave-skeleton shimmer" style={{ height }} />;
  if (track.status === "error") return <div className="wave-error" style={{ height }}>{track.error}</div>;

  const pos = (e: React.MouseEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
  };
  return (
    <canvas
      ref={canvas}
      className={`wave ${interactive ? "interactive" : ""}`}
      style={{ height }}
      onMouseMove={interactive ? (e) => setHover(pos(e)) : undefined}
      onMouseLeave={() => setHover(null)}
      onClick={interactive ? (e) => {
        const f = pos(e);
        const dur = track.duration_seconds ?? 0;
        if (isCurrent) seek(f * (getAudio().duration || dur));
        else {
          playQueue(build([track]));
          const once = () => {
            seek(f * (getAudio().duration || dur));
            getAudio().removeEventListener("loadedmetadata", once);
          };
          getAudio().addEventListener("loadedmetadata", once);
        }
      } : undefined}
    />
  );
}

/* ------------------------------------------------------------------ live visualiser */

export function Visualizer({ mode = "bars", className = "" }: { mode?: "bars" | "radial"; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const reduce = useReducedMotion();
  useEffect(() => {
    const c = ref.current;
    if (!c || reduce) return;
    let raf = 0;
    const data = new Uint8Array(1024);
    const styles = getComputedStyle(document.documentElement);
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const an = getAnalyser();
      const dpr = window.devicePixelRatio || 1;
      const w = c.clientWidth;
      const h = c.clientHeight;
      if (c.width !== Math.round(w * dpr)) {
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
      }
      const g = c.getContext("2d");
      if (!g) return;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      if (!an) return;
      an.getByteFrequencyData(data);
      const accent = styles.getPropertyValue("--dyn").trim() || "#ff3cac";
      const n = 96;
      if (mode === "bars") {
        const bw = w / n;
        for (let i = 0; i < n; i++) {
          const idx = Math.floor(Math.pow(i / n, 1.7) * 700);
          const v = data[idx] / 255;
          const bh = Math.pow(v, 1.4) * h;
          const grad = g.createLinearGradient(0, h, 0, h - bh);
          grad.addColorStop(0, accent);
          grad.addColorStop(1, "rgba(255,255,255,0.85)");
          g.fillStyle = grad;
          g.globalAlpha = 0.35 + v * 0.65;
          g.fillRect(i * bw + 1, h - bh, bw - 2, bh);
        }
        g.globalAlpha = 1;
      } else {
        const cx = w / 2;
        const cy = h / 2;
        const base = Math.min(w, h) * 0.3;
        g.strokeStyle = accent;
        g.lineWidth = 3;
        g.lineCap = "round";
        for (let i = 0; i < n; i++) {
          const idx = Math.floor(Math.pow(i / n, 1.6) * 600);
          const v = Math.pow(data[idx] / 255, 1.3);
          const a = (i / n) * Math.PI * 2 - Math.PI / 2;
          g.globalAlpha = 0.3 + v * 0.7;
          g.beginPath();
          g.moveTo(cx + Math.cos(a) * base, cy + Math.sin(a) * base);
          g.lineTo(cx + Math.cos(a) * (base + 8 + v * base * 0.7), cy + Math.sin(a) * (base + 8 + v * base * 0.7));
          g.stroke();
        }
        g.globalAlpha = 1;
      }
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [mode, reduce]);
  return <canvas ref={ref} className={`visualizer ${className}`} aria-hidden />;
}

/* ------------------------------------------------------------------ track row */

export function TrackRow({ track, index, list, showProject = true }: { track: Track; index: number; list: Track[]; showProject?: boolean }) {
  const theme = useUi((s) => s.theme);
  const { data: projects } = useProjects();
  const { data: images } = useImages();
  const current = usePlayer((s) => s.current());
  const isPlaying = usePlayer((s) => s.isPlaying);
  const playQueue = usePlayer((s) => s.playQueue);
  const build = useQueueBuilder();
  const active = current?.track.id === track.id;
  const v = trackVisual(track, projects, images, theme);
  const project = projects?.find((p) => p.id === track.project_id);
  const a = track.analysis;
  return (
    <motion.div className={`track-row ${active ? "active" : ""}`} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(index * 0.03, 0.3) }}
      onDoubleClick={() => playQueue(build(list), index)}>
      <span className="idx">{active && isPlaying ? <EqualizerIcon /> : index + 1}</span>
      <div className="track-cover-wrap">
        <Cover visual={v} alt="" className="track-cover" rounded={8} />
        <button className="row-play" onClick={() => playQueue(build(list), index)} disabled={track.status !== "ready"} aria-label="Play">
          {active && isPlaying ? "❚❚" : "▶"}
        </button>
      </div>
      <div className="track-meta">
        <strong>{track.title}</strong>
        <span className="muted small">
          {track.artist ?? track.kind}
          {showProject && project && <> · <Link to={`/projects/${project.id}`}>{project.name}</Link></>}
        </span>
      </div>
      <div className="track-wave"><WaveformSeek track={track} height={34} level={256} /></div>
      <div className="track-chips">
        {track.status === "processing" && <span className="chip pulse">Processing…</span>}
        {a?.tempo_bpm && <span className="chip mono">{Math.round(a.tempo_bpm)} BPM</span>}
        {a?.key?.label && a.key.key && <span className="chip mono">{a.key.label}</span>}
        {track.hls_status === "ready" && <span className="chip">HLS</span>}
      </div>
      <span className="muted mono small">{secondsToClock(track.duration_seconds ?? 0)}</span>
    </motion.div>
  );
}

export function EqualizerIcon() {
  return (
    <span className="eq" aria-label="Playing">
      <i /><i /><i />
    </span>
  );
}

/* ------------------------------------------------------------------ project card */

export function ProjectCard({ project, index = 0 }: { project: Project; index?: number }) {
  const v = useProjectVisual(project, "cover", "md");
  const { data: tracks } = useTracks(project.id);
  const playQueue = usePlayer((s) => s.playQueue);
  const current = usePlayer((s) => s.current());
  const isPlaying = usePlayer((s) => s.isPlaying);
  const build = useQueueBuilder();
  const ready = (tracks ?? []).filter((t) => t.status === "ready");
  const playingThis = !!current && current.track.project_id === project.id && isPlaying;
  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(index * 0.05, 0.4), type: "spring", stiffness: 260, damping: 26 }}>
      <Link to={`/projects/${project.id}`} className="project-card" viewTransition style={{ ["--card-accent" as string]: v.accent }}>
        <div className="project-card-art">
          <Cover visual={v} alt={project.name} className="vt-cover" />
          {ready.length > 0 && (
            <div className="card-play">
              <PlayButton playing={playingThis} onClick={() => playQueue(build(ready))} />
            </div>
          )}
        </div>
        <strong className="clamp">{project.name}</strong>
        <span className="muted small clamp">{[project.genre, project.bpm && `${Math.round(project.bpm)} BPM`, project.key && `${project.key} ${project.scale?.replace("_", " ") ?? ""}`].filter(Boolean).join(" · ")}</span>
      </Link>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ shelf */

export function Shelf({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="shelf">
      <header>
        <h2>{title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}

/* ------------------------------------------------------------------ modal */

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div className="modal" role="dialog" aria-label={title} initial={{ opacity: 0, y: 24, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }} onClick={(e) => e.stopPropagation()}>
            <header className="modal-head">
              <h3>{title}</h3>
              <button className="icon-btn" onClick={onClose} aria-label="Close">✕</button>
            </header>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ------------------------------------------------------------------ uploads */

export function UploadTrackButton({ projectId, label = "Upload audio" }: { projectId?: number | null; label?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const invalidate = useInvalidate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const useHls = useUi((s) => s.useHls);
  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    setError(null);
    try {
      for (const f of Array.from(files)) await api.uploadTrack(f, { project_id: projectId ?? null, hls: useHls });
      await invalidate([[...qk.tracks(projectId)], [...qk.tracks(null)]]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }
  return (
    <>
      <input ref={input} type="file" accept="audio/*" multiple hidden onChange={(e) => upload(e.target.files)} />
      <button className="primary" disabled={busy} onClick={() => input.current?.click()}>{busy ? "Uploading…" : `⤒ ${label}`}</button>
      {error && <span className="error-inline">{error}</span>}
    </>
  );
}

export function ImageUploadDialog({ open, onClose, projectId, defaultKind = "cover", onUploaded }: {
  open: boolean; onClose: () => void; projectId?: number | null; defaultKind?: ImageKind; onUploaded?: (id: string, kind: ImageKind) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [credit, setCredit] = useState("");
  const [license, setLicense] = useState<LicenseId>("own-work");
  const [kind, setKind] = useState<ImageKind>(defaultKind);
  const [source, setSource] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const invalidate = useInvalidate();
  useEffect(() => setKind(defaultKind), [defaultKind, open]);
  useEffect(() => {
    if (!file) return setPreview(null);
    const u = URL.createObjectURL(file);
    setPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  async function submit() {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const img = await api.uploadImage(file, { credit, license, kind, project_id: projectId ?? null, source_url: source || undefined });
      await invalidate([[...qk.images(null)], [...qk.images(projectId)]]);
      onUploaded?.(img.id, kind);
      setFile(null);
      setConfirm(false);
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal open={open} onClose={onClose} title="Add image">
      <div className="form">
        <label className="image-drop">
          <input type="file" accept="image/*" hidden onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          {preview ? <img src={preview} alt="preview" /> : <span>Choose a cover, artist photo or background</span>}
        </label>
        <div className="row">
          <label className="field"><span>Use as</span>
            <select value={kind} onChange={(e) => setKind(e.target.value as ImageKind)}>
              <option value="cover">Cover art</option>
              <option value="artist">Artist photo</option>
              <option value="background">Background</option>
            </select>
          </label>
          <label className="field"><span>License</span>
            <select value={license} onChange={(e) => setLicense(e.target.value as LicenseId)}>
              {LICENSES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
            </select>
          </label>
        </div>
        <label className="field"><span>Credit (photographer / designer)</span><input value={credit} onChange={(e) => setCredit(e.target.value)} placeholder="e.g. Your name, or the photographer" /></label>
        <label className="field"><span>Source URL (optional)</span><input value={source} onChange={(e) => setSource(e.target.value)} placeholder="Link to the license or original" /></label>
        <label className="check">
          <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} />
          I have the right to use this image. It is not a copyrighted photo of a celebrity or someone who has not agreed.
        </label>
        {error && <div className="error">{error}</div>}
        <div className="row end">
          <button className="ghost" onClick={onClose}>Cancel</button>
          <button className="primary" disabled={!file || !credit.trim() || !confirm || busy} onClick={submit}>{busy ? "Processing…" : "Upload"}</button>
        </div>
      </div>
    </Modal>
  );
}
