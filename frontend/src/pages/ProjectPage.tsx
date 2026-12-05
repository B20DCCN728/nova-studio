import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { api, LICENSES, type ImageKind, type Project } from "../api";
import { imageVisual, projectImageId, qk, useImages, useInvalidate, useProjects, useProjectVisual, useQueueBuilder, useTracks, useUpdateProject } from "../lib/data";
import { usePlayer } from "../store/player";
import { useUi } from "../store/ui";
import { Cover, ImageUploadDialog, NumberTicker, PlayButton, TrackRow, UploadTrackButton } from "../components/studio";
import { KaraokeLyrics } from "../components/KaraokeLyrics";
import { HarmonyPanel } from "../panels/HarmonyPanel";
import { LyricsPanel } from "../panels/LyricsPanel";
import { Page } from "./Page";

const TABS = ["Overview", "Takes", "Lyrics", "Harmony", "Assets"] as const;
type Tab = (typeof TABS)[number];

export function ProjectPage() {
  const { id } = useParams();
  const pid = Number(id);
  const { data: projects, isLoading } = useProjects();
  const project = projects?.find((p) => p.id === pid) ?? null;
  const setActive = useUi((s) => s.setActiveProject);
  const [tab, setTab] = useState<Tab>("Overview");
  useEffect(() => {
    if (project) setActive(project.id);
  }, [project?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (isLoading) return <Page><div className="page-pad"><div className="shimmer" style={{ height: 320, borderRadius: 24 }} /></div></Page>;
  if (!project) return <Page><div className="page-pad empty-state"><p className="display">Project not found</p><Link to="/projects" viewTransition>Back to projects</Link></div></Page>;
  return <ProjectView key={project.id} project={project} tab={tab} setTab={setTab} />;
}

function ProjectView({ project, tab, setTab }: { project: Project; tab: Tab; setTab: (t: Tab) => void }) {
  const cover = useProjectVisual(project, "cover", "lg");
  const artist = useProjectVisual(project, "artist", "lg");
  const { data: tracks = [] } = useTracks(project.id);
  const update = useUpdateProject();
  const playQueue = usePlayer((s) => s.playQueue);
  const current = usePlayer((s) => s.current());
  const isPlaying = usePlayer((s) => s.isPlaying);
  const build = useQueueBuilder();
  const ready = tracks.filter((t) => t.status === "ready");
  const save = async (patch: Partial<Project>) => {
    await update.mutateAsync({ id: project.id, patch });
  };
  const latest = ready[0]?.analysis;

  return (
    <Page className="project-page">
      <header className="project-hero" style={{ ["--hero-accent" as string]: cover.accent, ["--hero-dominant" as string]: cover.dominant }}>
        <div className="project-hero-bg" style={{ backgroundImage: `url("${artist.generated ? cover.url : artist.url}")` }} />
        <div className="project-hero-fade" />
        <div className="project-hero-inner">
          <Cover visual={cover} alt={project.name} className="project-cover vt-cover beat-glow" rounded={18} />
          <div className="project-hero-text">
            <span className="eyebrow">{project.genre ?? "Project"} · {project.status}</span>
            <h1 className="display project-title">{project.name}</h1>
            <div className="hero-stats">
              <div className="hstat"><span>BPM</span><strong><NumberTicker value={project.bpm} /></strong></div>
              <div className="hstat"><span>Key</span><strong>{project.key ? `${project.key} ${project.scale?.replace("_", " ") ?? ""}` : "—"}</strong></div>
              <div className="hstat"><span>Latest take</span><strong>{latest?.tempo_bpm ? <NumberTicker value={latest.tempo_bpm} decimals={1} suffix=" BPM" /> : "—"}</strong></div>
              <div className="hstat"><span>Takes</span><strong><NumberTicker value={tracks.length} /></strong></div>
            </div>
          </div>
        </div>
        <div className="project-actions">
          {ready.length > 0 && <PlayButton size={56} playing={isPlaying && current?.track.project_id === project.id} onClick={() => playQueue(build(ready))} />}
          <UploadTrackButton projectId={project.id} label="Upload take" />
        </div>
      </header>

      <div className="page-pad">
        <nav className="tabs">
          {TABS.map((t) => (
            <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>
              {t}
              {tab === t && <motion.span layoutId="tab-underline" className="tab-underline" />}
            </button>
          ))}
        </nav>
        <AnimatePresence mode="wait">
          <motion.div key={tab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.22 }}>
            {tab === "Overview" && (
              <div className="grid two">
                <section className="card">
                  <h3>Latest takes</h3>
                  {tracks.length ? <div className="track-list">{tracks.slice(0, 4).map((t, i) => <TrackRow key={t.id} track={t} index={i} list={tracks} showProject={false} />)}</div> : <p className="muted">No takes yet.</p>}
                </section>
                <section className="card">
                  <h3>Lyrics</h3>
                  {project.lyrics ? <div className="overview-lyrics"><KaraokeLyrics project={project} compact /></div> : <p className="muted">No lyrics yet. Write them in the Lyrics tab.</p>}
                </section>
                {project.notes && <section className="card"><h3>Notes</h3><p className="pre">{project.notes}</p></section>}
              </div>
            )}
            {tab === "Takes" && (
              tracks.length ? <div className="track-list">{tracks.map((t, i) => <TrackRow key={t.id} track={t} index={i} list={tracks} showProject={false} />)}</div>
                : <div className="empty-state"><p className="muted">Upload a demo, bounce or vocal take for this project.</p></div>
            )}
            {tab === "Lyrics" && (
              <div className="stack">
                {project.lyrics && ready.length > 0 && (
                  <section className="card karaoke-card">
                    <h3>Karaoke view</h3>
                    <p className="muted small">Play a take of this project, then use “Tap to sync” to stamp each line.</p>
                    <KaraokeLyrics project={project} />
                  </section>
                )}
                <LyricsPanel active={project} onSaveToProject={save} />
              </div>
            )}
            {tab === "Harmony" && <HarmonyPanel active={project} onSaveToProject={save} />}
            {tab === "Assets" && <Assets project={project} />}
          </motion.div>
        </AnimatePresence>
      </div>
    </Page>
  );
}

function Assets({ project }: { project: Project }) {
  const { data: images = [] } = useImages();
  const mine = images.filter((i) => i.project_id === project.id);
  const update = useUpdateProject();
  const invalidate = useInvalidate();
  const [dialog, setDialog] = useState<ImageKind | null>(null);
  const setRole = (role: "cover" | "artist", imageId: string | null) =>
    update.mutateAsync({ id: project.id, patch: { data: { ...(project.data ?? {}), [`${role}_image_id`]: imageId } } });
  const coverId = projectImageId(project, "cover");
  const artistId = projectImageId(project, "artist");
  const licenseLabel = (id: string) => LICENSES.find((l) => l.id === id)?.label ?? id;

  return (
    <div className="stack">
      <div className="notice">
        Use images you have the right to use: your own photos or your team's, cover art you own, licensed stock or AI images of no real person.
        Do not upload press or concert photos of famous artists. Every image keeps its credit and license.
      </div>
      <div className="row">
        <button className="primary" onClick={() => setDialog("cover")}>+ Cover art</button>
        <button onClick={() => setDialog("artist")}>+ Artist photo</button>
        <button className="ghost" onClick={() => setDialog("background")}>+ Background</button>
      </div>
      <div className="asset-grid">
        {mine.map((img, i) => (
          <motion.figure key={img.id} className="asset" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.04 }}>
            <Cover visual={imageVisual(img, "md")} alt={img.original_filename} rounded={12} />
            <figcaption>
              <div className="row between">
                <span className="chip">{img.kind}</span>
                <div className="swatches">{img.palette?.swatches.slice(0, 5).map((c) => <i key={c} style={{ background: c }} />)}</div>
              </div>
              <span className="small">© {img.credit} · {licenseLabel(img.license)}</span>
              <div className="row">
                <button className={coverId === img.id ? "chip on" : "chip"} onClick={() => setRole("cover", coverId === img.id ? null : img.id)}>{coverId === img.id ? "✓ Cover" : "Set cover"}</button>
                <button className={artistId === img.id ? "chip on" : "chip"} onClick={() => setRole("artist", artistId === img.id ? null : img.id)}>{artistId === img.id ? "✓ Artist" : "Set artist"}</button>
                <button className="chip danger" onClick={async () => {
                  await api.deleteImage(img.id);
                  if (coverId === img.id) await setRole("cover", null);
                  if (artistId === img.id) await setRole("artist", null);
                  await invalidate([[...qk.images(null)], [...qk.images(project.id)]]);
                }}>Delete</button>
              </div>
            </figcaption>
          </motion.figure>
        ))}
        {!mine.length && <p className="muted">No images yet. The project uses generated artwork in the current theme until you add one.</p>}
      </div>
      <ImageUploadDialog
        open={dialog !== null}
        defaultKind={dialog ?? "cover"}
        onClose={() => setDialog(null)}
        projectId={project.id}
        onUploaded={(id, kind) => {
          if (kind === "cover" && !coverId) void setRole("cover", id);
          if (kind === "artist" && !artistId) void setRole("artist", id);
        }}
      />
    </div>
  );
}
