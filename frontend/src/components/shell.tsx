import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { NavLink, useNavigate } from "react-router";
import { secondsToClock } from "@music-lab";
import { stripDiacritics, useHealth, useProjects, useProjectVisual, useQueueBuilder, useTracks } from "../lib/data";
import { THEMES, type ThemeId } from "../lib/themes";
import { getAudio, reloadCurrent, usePlayer } from "../store/player";
import { useUi } from "../store/ui";
import { Cover, EqualizerIcon, PlayButton, Visualizer, WaveformSeek } from "./studio";
import { KaraokeLyrics } from "./KaraokeLyrics";

export const NAV = [
  { to: "/", label: "Home", icon: "⌂", end: true },
  { to: "/beats", label: "Beat Studio", icon: "◉" },
  { to: "/library", label: "Library", icon: "▦" },
  { to: "/projects", label: "Projects", icon: "▤" },
  { to: "/analyze", label: "Analyze", icon: "∿" },
  { to: "/harmony", label: "Harmony & MIDI", icon: "♯" },
  { to: "/vocal", label: "Vocal pitch", icon: "♪" },
  { to: "/lyrics", label: "Lyrics", icon: "✎" },
  { to: "/agents", label: "Agents", icon: "◎" },
  { to: "/models", label: "Models & keys", icon: "⚿" },
];

/* ------------------------------------------------------------------ sidebar */

function SidebarProject({ id }: { id: number }) {
  const { data: projects } = useProjects();
  const p = projects?.find((x) => x.id === id);
  const v = useProjectVisual(p, "cover", "sm");
  const current = usePlayer((s) => s.current());
  const isPlaying = usePlayer((s) => s.isPlaying);
  if (!p) return null;
  const playing = isPlaying && current?.track.project_id === p.id;
  return (
    <NavLink to={`/projects/${p.id}`} className="side-project" viewTransition>
      <Cover visual={v} alt="" className="side-cover" rounded={6} />
      <div>
        <strong className={playing ? "accent" : ""}>{p.name}</strong>
        <span className="muted small">{p.status} · {p.bpm ? `${Math.round(p.bpm)} BPM` : "—"}</span>
      </div>
      {playing && <EqualizerIcon />}
    </NavLink>
  );
}

export function Sidebar() {
  const { data: projects } = useProjects();
  const health = useHealth();
  const setPalette = useUi((s) => s.setPalette);
  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="logo-mark" />
        <div>
          <strong>Nova Studio</strong>
          <span className="muted small">AI music · local-first</span>
        </div>
      </div>
      <button className="search-btn" onClick={() => setPalette(true)}>
        <span>⌕ Search or jump…</span>
        <kbd>Ctrl K</kbd>
      </button>
      <nav className="nav">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} viewTransition className={({ isActive }) => (isActive ? "active" : "")}>
            <span className="nav-icon">{n.icon}</span>
            <span>{n.label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="side-library">
        <header>
          <span className="muted small upper">Your projects</span>
          <NavLink to="/projects" className="muted small">All</NavLink>
        </header>
        <div className="side-list">
          {(projects ?? []).slice(0, 12).map((p) => <SidebarProject key={p.id} id={p.id} />)}
        </div>
      </div>
      <footer className="side-status">
        <span className={`dot ${health.isError ? "off" : "on"}`} />
        {health.isError ? "API offline" : health.data ? `API ${health.data.version}` : "Connecting…"}
        {health.data && <span className="muted small">· FFmpeg {health.data.ffmpeg ? "on" : "off"} · Agents {health.data.agents.enabled ? "on" : "off"}</span>}
      </footer>
    </aside>
  );
}

/* ------------------------------------------------------------------ player bar */

function useTime() {
  const [t, setT] = useState(0);
  useEffect(() => {
    let raf = 0;
    let last = -1;
    const loop = () => {
      const now = getAudio().currentTime;
      if (Math.abs(now - last) > 0.2) {
        last = now;
        setT(now);
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, []);
  return t;
}

export function PlayerBar() {
  const item = usePlayer((s) => s.current());
  const { isPlaying, toggle, next, prev, duration, volume, setVolume, muted, toggleMute, buffering, source, error } = usePlayer();
  const setNowPlaying = useUi((s) => s.setNowPlaying);
  const nowPlayingOpen = useUi((s) => s.nowPlayingOpen);
  const toggleRight = useUi((s) => s.toggleRightPanel);
  const useHls = useUi((s) => s.useHls);
  const setUseHls = useUi((s) => s.setUseHls);
  const t = useTime();
  if (!item) {
    return (
      <footer className="player-bar empty">
        <span className="muted">Nothing playing. Upload a demo in the Library, then press play.</span>
      </footer>
    );
  }
  const visual = { url: item.art, accent: "", dominant: "#111", generated: true };
  return (
    <footer className="player-bar">
      <div className="pb-left">
        <button className="pb-cover-btn" onClick={() => setNowPlaying(true)} aria-label="Open Now Playing">
          {!nowPlayingOpen && <Cover visual={visual} alt="" className="pb-cover" layoutId="np-cover" rounded={8} />}
        </button>
        <div className="pb-meta">
          <strong className="clamp">{item.track.title}</strong>
          <span className="muted small clamp">{item.track.artist ?? item.subtitle}</span>
        </div>
      </div>
      <div className="pb-center">
        <div className="pb-controls">
          <button className="icon-btn" onClick={prev} aria-label="Previous">⏮</button>
          <PlayButton playing={isPlaying} onClick={toggle} size={40} />
          <button className="icon-btn" onClick={next} aria-label="Next">⏭</button>
        </div>
        <div className="pb-seek">
          <span className="mono small muted">{secondsToClock(t)}</span>
          <div className="pb-wave"><WaveformSeek track={item.track} height={30} level={1024} /></div>
          <span className="mono small muted">{secondsToClock(duration || item.track.duration_seconds || 0)}</span>
        </div>
      </div>
      <div className="pb-right">
        {buffering && <span className="chip pulse">Buffering</span>}
        {error && <span className="chip danger" title={error}>Error</span>}
        <button
          className={`chip toggle ${useHls ? "on" : ""}`}
          title={item.track.hls_status === "ready" ? "Switch between HLS and progressive streaming" : "HLS renditions not built for this track"}
          onClick={() => {
            setUseHls(!useHls);
            void reloadCurrent();
          }}
        >
          {source === "hls" ? "HLS" : item.track.formats?.opus || item.track.formats?.aac ? "Opus/AAC" : "Original"}
        </button>
        <button className="icon-btn" onClick={toggleMute} aria-label="Mute">{muted || volume === 0 ? "🔇" : "🔊"}</button>
        <input className="volume" type="range" min={0} max={1} step={0.01} value={muted ? 0 : volume} onChange={(e) => setVolume(Number(e.target.value))} aria-label="Volume" />
        <button className="icon-btn" onClick={toggleRight} aria-label="Toggle side panel">▣</button>
        <button className="icon-btn" onClick={() => setNowPlaying(true)} aria-label="Full screen">⤢</button>
      </div>
    </footer>
  );
}

/* ------------------------------------------------------------------ right panel */

export function RightPanel() {
  const item = usePlayer((s) => s.current());
  const queue = usePlayer((s) => s.queue);
  const index = usePlayer((s) => s.index);
  const playQueue = usePlayer((s) => s.playQueue);
  const { data: projects } = useProjects();
  const project = projects?.find((p) => p.id === item?.track.project_id);
  const a = item?.track.analysis;
  return (
    <aside className="right-panel">
      <AnimatePresence mode="wait">
        {item ? (
          <motion.div key={item.track.id} className="rp-inner" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.25 }}>
            <span className="muted small upper">Now playing</span>
            <Cover visual={{ url: item.art, accent: "", dominant: "#111", generated: true }} alt="" className="rp-cover beat-glow" />
            <div>
              <h3 className="clamp">{item.track.title}</h3>
              <span className="muted">{item.track.artist ?? item.subtitle}</span>
            </div>
            <div className="mini-stats">
              <div><span className="muted small">Tempo</span><strong className="mono">{a?.tempo_bpm ? Math.round(a.tempo_bpm) : "—"}</strong></div>
              <div><span className="muted small">Key</span><strong className="mono">{a?.key?.key ? a.key.label : "—"}</strong></div>
              <div><span className="muted small">Peak</span><strong className="mono">{a?.levels ? a.levels.peak_dbfs.toFixed(1) : "—"}</strong></div>
            </div>
            {project?.lyrics && (
              <div className="rp-lyrics">
                <KaraokeLyrics project={project} compact />
              </div>
            )}
            {queue.length > 1 && (
              <div className="rp-queue">
                <span className="muted small upper">Next in queue</span>
                {queue.slice(index + 1, index + 6).map((q, i) => (
                  <button key={q.track.id} className="queue-item" onClick={() => playQueue(queue, index + 1 + i)}>
                    <img src={q.art} alt="" />
                    <span className="clamp">{q.track.title}</span>
                  </button>
                ))}
              </div>
            )}
          </motion.div>
        ) : (
          <motion.div key="empty" className="rp-inner empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <span className="muted small upper">Now playing</span>
            <p className="muted">Play a track to see artwork, live stats, synced lyrics and the queue here.</p>
          </motion.div>
        )}
      </AnimatePresence>
    </aside>
  );
}

/* ------------------------------------------------------------------ full-screen now playing */

export function NowPlayingFullscreen() {
  const open = useUi((s) => s.nowPlayingOpen);
  const setOpen = useUi((s) => s.setNowPlaying);
  const item = usePlayer((s) => s.current());
  const { isPlaying, toggle, next, prev, duration } = usePlayer();
  const { data: projects } = useProjects();
  const project = projects?.find((p) => p.id === item?.track.project_id);
  const t = useTime();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);
  return (
    <AnimatePresence>
      {open && item && (
        <motion.div className="np-full" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }}>
          <motion.div className="np-bg" style={{ backgroundImage: `url("${item.art}")` }} initial={{ scale: 1.25 }} animate={{ scale: 1.1 }} transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }} />
          <div className="np-scrim" />
          <button className="icon-btn np-close" onClick={() => setOpen(false)} aria-label="Close">⌄</button>
          <div className="np-grid">
            <div className="np-left">
              <div className="np-art-wrap">
                <Visualizer mode="radial" className="np-radial" />
                <Cover visual={{ url: item.art, accent: "", dominant: "#111", generated: true }} alt="" className="np-cover beat-glow" layoutId="np-cover" rounded={24} />
              </div>
              <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
                <h1 className="display np-title">{item.track.title}</h1>
                <span className="np-sub">{item.track.artist ?? item.subtitle}</span>
              </motion.div>
              <div className="np-seek">
                <WaveformSeek track={item.track} height={64} level={4096} />
                <div className="row between mono small muted"><span>{secondsToClock(t)}</span><span>{secondsToClock(duration)}</span></div>
              </div>
              <div className="np-controls">
                <button className="icon-btn big" onClick={prev}>⏮</button>
                <PlayButton playing={isPlaying} onClick={toggle} size={72} />
                <button className="icon-btn big" onClick={next}>⏭</button>
              </div>
            </div>
            <motion.div className="np-right" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2, type: "spring", stiffness: 200, damping: 28 }}>
              {project?.lyrics ? <KaraokeLyrics project={project} /> : <div className="np-empty-lyrics"><Visualizer mode="bars" className="np-bars" /><p className="muted">Link this track to a project with lyrics to see them synced here.</p></div>}
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ------------------------------------------------------------------ beat pulse driver */

/** Writes --beat (0..1) on <html> following the analysed beat grid of the current track. */
export function BeatDriver() {
  const item = usePlayer((s) => s.current());
  const isPlaying = usePlayer((s) => s.isPlaying);
  const reduce = useReducedMotion();
  useEffect(() => {
    const root = document.documentElement;
    const beats = item?.track.analysis?.beat_times ?? [];
    if (!isPlaying || reduce || beats.length < 4) {
      root.style.setProperty("--beat", "0");
      return;
    }
    // extend the (capped) beat list with the median interval
    const intervals = beats.slice(1).map((b, i) => b - beats[i]).sort((a, b) => a - b);
    const period = intervals[Math.floor(intervals.length / 2)] || 0.5;
    let raf = 0;
    const loop = () => {
      const tt = getAudio().currentTime;
      let lastBeat: number;
      if (tt <= beats[beats.length - 1]) {
        let lo = 0;
        let hi = beats.length - 1;
        while (lo < hi) {
          const mid = (lo + hi + 1) >> 1;
          if (beats[mid] <= tt) lo = mid;
          else hi = mid - 1;
        }
        lastBeat = beats[lo] <= tt ? beats[lo] : tt - period;
      } else {
        const last = beats[beats.length - 1];
        lastBeat = last + Math.floor((tt - last) / period) * period;
      }
      const since = tt - lastBeat;
      root.style.setProperty("--beat", Math.max(0, 1 - since / (period * 0.6)).toFixed(3));
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => {
      cancelAnimationFrame(raf);
      root.style.setProperty("--beat", "0");
    };
  }, [item, isPlaying, reduce]);
  return null;
}

/* ------------------------------------------------------------------ command palette */

interface Cmd {
  id: string;
  label: string;
  hint: string;
  run: () => void;
}

export function CommandPalette() {
  const open = useUi((s) => s.paletteOpen);
  const setOpen = useUi((s) => s.setPalette);
  const setTheme = useUi((s) => s.setTheme);
  const setNowPlaying = useUi((s) => s.setNowPlaying);
  const navigate = useNavigate();
  const { data: projects } = useProjects();
  const { data: tracks } = useTracks();
  const playQueue = usePlayer((s) => s.playQueue);
  const toggle = usePlayer((s) => s.toggle);
  const build = useQueueBuilder();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(!useUi.getState().paletteOpen);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setOpen]);

  useEffect(() => {
    if (open) {
      setQ("");
      setSel(0);
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  const commands = useMemo<Cmd[]>(() => {
    const go = (to: string) => () => navigate(to, { viewTransition: true });
    return [
      ...NAV.map((n) => ({ id: `nav:${n.to}`, label: n.label, hint: "Go to", run: go(n.to) })),
      ...(projects ?? []).map((p) => ({ id: `p:${p.id}`, label: p.name, hint: "Project", run: go(`/projects/${p.id}`) })),
      ...(tracks ?? []).filter((t) => t.status === "ready").map((t) => ({ id: `t:${t.id}`, label: t.title, hint: "Play track", run: () => playQueue(build([t])) })),
      ...THEMES.map((th) => ({ id: `theme:${th.id}`, label: `Theme: ${th.name}`, hint: th.tagline, run: () => setTheme(th.id as ThemeId) })),
      { id: "np", label: "Open Now Playing", hint: "Player", run: () => setNowPlaying(true) },
      { id: "toggle", label: "Play / pause", hint: "Space", run: toggle },
    ];
  }, [projects, tracks, navigate, playQueue, build, setTheme, setNowPlaying, toggle]);

  const filtered = useMemo(() => {
    const needle = stripDiacritics(q.trim());
    if (!needle) return commands.slice(0, 12);
    return commands.filter((c) => stripDiacritics(`${c.label} ${c.hint}`).includes(needle)).slice(0, 12);
  }, [q, commands]);

  function run(c: Cmd | undefined) {
    if (!c) return;
    setOpen(false);
    c.run();
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="palette-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)}>
          <motion.div className="palette" initial={{ opacity: 0, y: -20, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10, scale: 0.98 }} transition={{ type: "spring", stiffness: 420, damping: 34 }} onClick={(e) => e.stopPropagation()}>
            <input ref={inputRef} value={q} placeholder="Search projects, tracks, pages, themes… (không dấu cũng được)" onChange={(e) => { setQ(e.target.value); setSel(0); }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(filtered.length - 1, s + 1)); }
                if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
                if (e.key === "Enter") run(filtered[sel]);
                if (e.key === "Escape") setOpen(false);
              }} />
            <ul>
              {filtered.map((c, i) => (
                <li key={c.id} className={i === sel ? "sel" : ""} onMouseEnter={() => setSel(i)} onClick={() => run(c)}>
                  <span>{c.label}</span>
                  <span className="muted small">{c.hint}</span>
                </li>
              ))}
              {!filtered.length && <li className="muted">No matches</li>}
            </ul>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ------------------------------------------------------------------ theme switcher */

export function ThemeSwitcher() {
  const theme = useUi((s) => s.theme);
  const setTheme = useUi((s) => s.setTheme);
  return (
    <div className="theme-switcher" role="radiogroup" aria-label="Theme">
      {THEMES.map((t) => (
        <button key={t.id} role="radio" aria-checked={theme === t.id} className={theme === t.id ? "on" : ""} title={`${t.name}: ${t.tagline}`} onClick={() => setTheme(t.id)}
          style={{ background: `linear-gradient(135deg, ${t.art[2]}, ${t.accent})` }}>
          {theme === t.id && <motion.span layoutId="theme-dot" className="theme-dot" />}
        </button>
      ))}
    </div>
  );
}
