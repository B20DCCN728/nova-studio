import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import type { Project } from "../api";
import { qk, useInvalidate, useProjects, useUpdateProject } from "../lib/data";
import { useUi } from "../store/ui";
import { ProjectCard } from "../components/studio";
import { AgentsPanel } from "../panels/AgentsPanel";
import { AnalyzePanel } from "../panels/AnalyzePanel";
import { HarmonyPanel } from "../panels/HarmonyPanel";
import { LyricsPanel } from "../panels/LyricsPanel";
import { ProjectsPanel } from "../panels/ProjectsPanel";
import { VocalPanel } from "../panels/VocalPanel";
import { Page, PageHeader } from "./Page";

function useActive() {
  const { data: projects } = useProjects();
  const activeId = useUi((s) => s.activeProjectId);
  const active = projects?.find((p) => p.id === activeId) ?? null;
  const update = useUpdateProject();
  const save = async (patch: Partial<Project>) => {
    if (active) await update.mutateAsync({ id: active.id, patch });
  };
  return { active, save };
}

export function ProjectsPage() {
  const { data: projects = [] } = useProjects();
  const activeId = useUi((s) => s.activeProjectId);
  const setActive = useUi((s) => s.setActiveProject);
  const invalidate = useInvalidate();
  const [manage, setManage] = useState(false);
  return (
    <Page>
      <div className="page-pad">
        <PageHeader
          title="Projects"
          subtitle={`${projects.length} songs in progress`}
          actions={<button className="primary" onClick={() => { setActive(null); setManage(true); }}>+ New project</button>}
        />
        <div className="card-grid">
          {projects.map((p, i) => <ProjectCard key={p.id} project={p} index={i} />)}
        </div>
        <button className="ghost manage-toggle" onClick={() => setManage((m) => !m)}>{manage ? "Hide editor" : "Edit project details"}</button>
        <AnimatePresence>
          {manage && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} style={{ overflow: "hidden" }}>
              <ProjectsPanel projects={projects} activeId={activeId} onSelect={setActive} onChanged={async () => { await invalidate([[...qk.projects]]); }} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Page>
  );
}

function ActiveHint({ active }: { active: Project | null }) {
  return <span className="muted small">{active ? `Saving to “${active.name}”` : "Select a project in the sidebar or Projects page to save results"}</span>;
}

export function AnalyzePage() {
  const { active, save } = useActive();
  return <Page><div className="page-pad"><PageHeader title="Audio analysis" subtitle="Tempo, key, chroma, levels. Estimates, verify by ear." actions={<ActiveHint active={active} />} /><AnalyzePanel active={active} onSaveToProject={save} /></div></Page>;
}

export function HarmonyPage() {
  const { active, save } = useActive();
  return <Page><div className="page-pad"><PageHeader title="Harmony & MIDI" subtitle="Progressions, motifs, MIDI export." actions={<ActiveHint active={active} />} /><HarmonyPanel active={active} onSaveToProject={save} /></div></Page>;
}

export function VocalPage() {
  return <Page><div className="page-pad"><PageHeader title="Vocal pitch" subtitle="pYIN pitch tracking on an isolated vocal stem." /><VocalPanel /></div></Page>;
}

export function LyricsPage() {
  const { active, save } = useActive();
  return <Page><div className="page-pad"><PageHeader title="Lyrics" subtitle="Syllables, vần, bằng/trắc." actions={<ActiveHint active={active} />} /><LyricsPanel key={active?.id ?? "none"} active={active} onSaveToProject={save} /></div></Page>;
}

export function AgentsPage() {
  const { active } = useActive();
  return <Page><div className="page-pad"><PageHeader title="Agents" subtitle="Optional assistants via your own OpenAI-compatible key." /><AgentsPanel active={active} /></div></Page>;
}
