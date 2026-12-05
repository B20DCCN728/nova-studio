import { motion } from "motion/react";
import { useMemo, useState } from "react";
import { api, type TrackKind } from "../api";
import { qk, stripDiacritics, useInvalidate, useProjects, useQueueBuilder, useTracks } from "../lib/data";
import { usePlayer } from "../store/player";
import { useUi } from "../store/ui";
import { PlayButton, TrackRow, UploadTrackButton } from "../components/studio";
import { Page, PageHeader } from "./Page";

const KINDS: (TrackKind | "all")[] = ["all", "demo", "bounce", "reference", "vocal", "stem"];

export function Library() {
  const { data: tracks = [], isLoading } = useTracks();
  const { data: projects = [] } = useProjects();
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<TrackKind | "all">("all");
  const [project, setProject] = useState<number | "all">("all");
  const useHls = useUi((s) => s.useHls);
  const setUseHls = useUi((s) => s.setUseHls);
  const playQueue = usePlayer((s) => s.playQueue);
  const isPlaying = usePlayer((s) => s.isPlaying);
  const build = useQueueBuilder();
  const invalidate = useInvalidate();

  const list = useMemo(() => {
    const needle = stripDiacritics(q);
    return tracks.filter((t) =>
      (kind === "all" || t.kind === kind) &&
      (project === "all" || t.project_id === project) &&
      (!needle || stripDiacritics(`${t.title} ${t.artist ?? ""} ${t.analysis?.key?.label ?? ""}`).includes(needle)));
  }, [tracks, q, kind, project]);

  const missingHls = list.filter((t) => t.status === "ready" && t.hls_status === "none");

  return (
    <Page>
      <div className="page-pad">
        <PageHeader
          title="Library"
          subtitle={`${tracks.length} takes · Opus/AAC progressive streaming with seeking${useHls ? " · HLS preferred" : ""}`}
          actions={
            <>
              {list.some((t) => t.status === "ready") && <PlayButton playing={isPlaying} onClick={() => playQueue(build(list))} label="Play all" />}
              <UploadTrackButton projectId={project === "all" ? null : project} />
            </>
          }
        />
        <div className="filters">
          <input className="search" placeholder="Search title, artist, key…" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="segmented">
            {KINDS.map((k) => (
              <button key={k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>
                {kind === k && <motion.span layoutId="seg-kind" className="seg-bg" />}
                <span>{k}</span>
              </button>
            ))}
          </div>
          <select value={project} onChange={(e) => setProject(e.target.value === "all" ? "all" : Number(e.target.value))}>
            <option value="all">All projects</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <label className="check">
            <input type="checkbox" checked={useHls} onChange={(e) => setUseHls(e.target.checked)} /> Prefer HLS (adaptive bitrate)
          </label>
          {useHls && missingHls.length > 0 && (
            <button className="ghost" onClick={async () => { for (const t of missingHls) await api.requestHls(t.id); await invalidate([[...qk.tracks(null)]]); }}>
              Build HLS for {missingHls.length} track{missingHls.length > 1 ? "s" : ""}
            </button>
          )}
        </div>
        {isLoading ? (
          <div className="track-list">{Array.from({ length: 5 }, (_, i) => <div key={i} className="track-row shimmer" style={{ height: 56 }} />)}</div>
        ) : list.length ? (
          <div className="track-list">{list.map((t, i) => <TrackRow key={t.id} track={t} index={i} list={list} />)}</div>
        ) : (
          <div className="empty-state">
            <p className="display">No takes yet</p>
            <p className="muted">Upload WAV, MP3, FLAC or M4A. Each upload is analyzed (tempo, key, levels) and transcoded to Opus + AAC for smooth streaming.</p>
          </div>
        )}
      </div>
    </Page>
  );
}
