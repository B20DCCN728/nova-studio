// Synced lyrics. Timestamps come from "tap to sync" (press the button or Enter on each line
// while the demo plays) and are stored in project.data.lyric_sync[trackId]. Without them the
// lines are spread evenly over the track as an approximation.
import { motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Project } from "../api";
import { useUpdateProject } from "../lib/data";
import { getAudio, usePlayer } from "../store/player";

const TAG = /^\s*(\[[^\]]+\]|\([^)]+\)|#+\s.+|[\p{L} ]{2,20}\s*\d*\s*:)\s*$/u;

export function lyricLines(text: string): string[] {
  return text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !TAG.test(l));
}

type SyncMap = Record<string, number[]>;

export function KaraokeLyrics({ project, compact = false }: { project: Project; compact?: boolean }) {
  const item = usePlayer((s) => s.current());
  const duration = usePlayer((s) => s.duration);
  const seek = usePlayer((s) => s.seek);
  const update = useUpdateProject();
  const lines = useMemo(() => lyricLines(project.lyrics ?? ""), [project.lyrics]);
  const stored = ((project.data as Record<string, unknown> | null)?.lyric_sync ?? {}) as SyncMap;
  const trackId = item?.track.id ?? "";
  const saved = stored[trackId];
  const [syncing, setSyncing] = useState(false);
  const [draft, setDraft] = useState<number[]>([]);
  const [active, setActive] = useState(-1);
  const box = useRef<HTMLDivElement>(null);

  const times = useMemo(() => {
    if (syncing) return draft;
    if (saved && saved.length === lines.length) return saved;
    const d = duration || item?.track.duration_seconds || 0;
    if (!d || !lines.length) return [];
    const start = d * 0.06;
    return lines.map((_, i) => start + (i * (d * 0.9)) / lines.length);
  }, [syncing, draft, saved, lines, duration, item?.track.duration_seconds]);
  const approx = !syncing && !(saved && saved.length === lines.length);

  useEffect(() => {
    if (!item || item.track.project_id !== project.id) return;
    let raf = 0;
    const loop = () => {
      const t = getAudio().currentTime;
      let idx = -1;
      for (let i = 0; i < times.length; i++) if (times[i] <= t) idx = i;
      setActive((a) => (a === idx ? a : idx));
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [times, item, project.id]);

  useEffect(() => {
    const el = box.current?.querySelector<HTMLElement>(`[data-line="${active}"]`);
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [active]);

  const stamp = () => {
    if (!syncing) return;
    setDraft((d) => {
      if (d.length >= lines.length) return d;
      const next = [...d, Number(getAudio().currentTime.toFixed(2))];
      if (next.length === lines.length) void finish(next);
      return next;
    });
  };
  async function finish(t: number[]) {
    setSyncing(false);
    await update.mutateAsync({ id: project.id, patch: { data: { ...(project.data ?? {}), lyric_sync: { ...stored, [trackId]: t } } } });
  }
  useEffect(() => {
    if (!syncing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        stamp();
      }
      if (e.key === "Escape") setSyncing(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const isThisProject = item?.track.project_id === project.id;
  return (
    <div className={`karaoke ${compact ? "compact" : ""}`}>
      {!compact && (
        <div className="karaoke-bar">
          <span className="muted small">{syncing ? `Tap Enter on each line as it starts (${draft.length}/${lines.length})` : approx ? "Approximate timing" : "Synced"}</span>
          {isThisProject && (syncing ? (
            <>
              <button className="primary" onClick={stamp}>Stamp line</button>
              <button className="ghost" onClick={() => setSyncing(false)}>Cancel</button>
            </>
          ) : (
            <button className="ghost" onClick={() => { setDraft([]); setSyncing(true); seek(0); }}>Tap to sync</button>
          ))}
        </div>
      )}
      <div className="karaoke-lines" ref={box}>
        {lines.map((l, i) => (
          <motion.p
            key={i}
            data-line={i}
            className={i === active ? "on" : i < active ? "past" : ""}
            animate={{ scale: i === active ? 1 : 0.94, opacity: i === active ? 1 : i < active ? 0.35 : 0.55 }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            onClick={() => times[i] != null && isThisProject && seek(times[i])}
          >
            {l}
          </motion.p>
        ))}
      </div>
    </div>
  );
}
