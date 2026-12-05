import { motion, useScroll, useTransform } from "motion/react";
import { useRef } from "react";
import { Link } from "react-router";
import { useProjects, useProjectVisual, useQueueBuilder, useTracks } from "../lib/data";
import { themeById } from "../lib/themes";
import { usePlayer } from "../store/player";
import { useUi } from "../store/ui";
import { NumberTicker, PlayButton, ProjectCard, Shelf, TrackRow, UploadTrackButton } from "../components/studio";
import { ThemeSwitcher } from "../components/shell";
import { Page } from "./Page";

export function Home() {
  const { data: projects = [] } = useProjects();
  const { data: tracks = [] } = useTracks();
  const activeId = useUi((s) => s.activeProjectId);
  const theme = useUi((s) => s.theme);
  const hero = projects.find((p) => p.id === activeId) ?? projects[0] ?? null;
  const artist = useProjectVisual(hero, "artist", "lg");
  const heroTracks = tracks.filter((t) => t.project_id === hero?.id && t.status === "ready");
  const playQueue = usePlayer((s) => s.playQueue);
  const current = usePlayer((s) => s.current());
  const isPlaying = usePlayer((s) => s.isPlaying);
  const build = useQueueBuilder();
  const heroRef = useRef<HTMLDivElement>(null);
  const scroller = typeof document !== "undefined" ? document.querySelector<HTMLElement>(".main-scroll") : null;
  const { scrollY } = useScroll({ container: scroller ? { current: scroller } : undefined });
  const y = useTransform(scrollY, [0, 400], [0, 120]);
  const fade = useTransform(scrollY, [0, 360], [1, 0.2]);
  const latest = heroTracks[0];
  const hour = new Date().getHours();
  const greet = hour < 11 ? "Chào buổi sáng" : hour < 18 ? "Chào buổi chiều" : "Chào buổi tối";
  const ticker = [...projects, ...projects];

  return (
    <Page className="home">
      <section className="hero" ref={heroRef} style={{ ["--hero-accent" as string]: artist.accent }}>
        <motion.div className="hero-art" style={{ y }}>
          <img src={artist.url} alt="" className={`duotone ${artist.generated ? "generated" : ""}`} />
        </motion.div>
        <div className="hero-mesh" />
        <div className="hero-grain" />
        <motion.div className="hero-content" style={{ opacity: fade }}>
          <span className="eyebrow">{greet} · {themeById(theme).name}</span>
          {hero ? (
            <>
              <motion.h1 className="display hero-title" initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 120, damping: 20 }}>
                {hero.name}
              </motion.h1>
              <div className="hero-stats">
                <div className="hstat"><span>BPM</span><strong><NumberTicker value={hero.bpm} /></strong></div>
                <div className="hstat"><span>Key</span><strong>{hero.key ? `${hero.key} ${hero.scale?.replace("_", " ") ?? ""}` : "—"}</strong></div>
                <div className="hstat"><span>Status</span><strong className="status-pill">{hero.status}</strong></div>
                <div className="hstat"><span>Takes</span><strong><NumberTicker value={tracks.filter((t) => t.project_id === hero.id).length} /></strong></div>
              </div>
              <div className="hero-actions">
                {latest && (
                  <PlayButton size={60} playing={isPlaying && current?.track.project_id === hero.id} onClick={() => playQueue(build(heroTracks))} label="Play latest take" />
                )}
                <Link to={`/projects/${hero.id}`} className="btn glass" viewTransition>Open project</Link>
                {!latest && <UploadTrackButton projectId={hero.id} label="Upload first demo" />}
              </div>
              {!artist.generated ? null : <span className="hero-note muted small">Generated artwork. Add your own artist photo in the project's Assets tab.</span>}
            </>
          ) : (
            <>
              <h1 className="display hero-title">Make something new.</h1>
              <p className="muted">Create a project, upload a demo and the studio fills with your artwork, stats and synced lyrics.</p>
              <div className="hero-actions"><Link to="/projects" className="btn primary" viewTransition>Create a project</Link></div>
            </>
          )}
        </motion.div>
        <div className="hero-theme"><ThemeSwitcher /></div>
      </section>

      {projects.length > 0 && (
        <div className="marquee" aria-hidden>
          <div className="marquee-track">
            {ticker.map((p, i) => (
              <span key={i} className="marquee-item">
                <strong>{p.name}</strong>
                <span className="mono">{p.bpm ? `${Math.round(p.bpm)} BPM` : "— BPM"}</span>
                <span className="mono">{p.key ?? "—"}</span>
                <span className={`delta ${i % 3 === 0 ? "up" : "flat"}`}>{p.status}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="page-pad">
        <Shelf title="Continue working" action={<Link to="/projects" className="muted small" viewTransition>Show all</Link>}>
          <div className="card-grid">
            {projects.slice(0, 6).map((p, i) => <ProjectCard key={p.id} project={p} index={i} />)}
          </div>
        </Shelf>
        <Shelf title="Recent takes" action={<UploadTrackButton projectId={hero?.id} />}>
          {tracks.length ? (
            <div className="track-list">{tracks.slice(0, 8).map((t, i) => <TrackRow key={t.id} track={t} index={i} list={tracks.slice(0, 8)} />)}</div>
          ) : (
            <p className="muted">No audio yet. Upload a demo, a bounce or a reference you have the right to use.</p>
          )}
        </Shelf>
      </div>
    </Page>
  );
}
