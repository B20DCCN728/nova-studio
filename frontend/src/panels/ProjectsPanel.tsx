import { useEffect, useState } from "react";
import { api, KEYS, SCALES, STATUSES, type Project, type ProjectInput } from "../api";
import { Card, ErrorBox, Field } from "../components/ui";

const EMPTY: ProjectInput = { name: "", artist: "", genre: "Rap", status: "idea", bpm: 90, key: "A", scale: "minor", notes: "" };

export function ProjectsPanel({ projects, activeId, onSelect, onChanged }: {
  projects: Project[]; activeId: number | null; onSelect: (id: number | null) => void; onChanged: () => Promise<void>;
}) {
  const active = projects.find((p) => p.id === activeId) ?? null;
  const [form, setForm] = useState<ProjectInput>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(active ? { ...active } : EMPTY);
  }, [active?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = <K extends keyof ProjectInput>(k: K, v: ProjectInput[K]) => setForm((f) => ({ ...f, [k]: v }));

  async function save() {
    setSaving(true);
    setError(null);
    const payload: ProjectInput = {
      name: form.name?.trim(),
      artist: form.artist || null,
      genre: form.genre || null,
      status: form.status,
      bpm: form.bpm ? Number(form.bpm) : null,
      key: form.key || null,
      scale: form.scale || null,
      notes: form.notes || null,
    };
    try {
      if (active) await api.updateProject(active.id, payload);
      else {
        const p = await api.createProject(payload);
        onSelect(p.id);
      }
      await onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!active) return;
    try {
      await api.deleteProject(active.id);
      onSelect(null);
      await onChanged();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="grid two">
      <Card title="Projects" actions={<button className="ghost" onClick={() => onSelect(null)}>+ New</button>}>
        {projects.length === 0 && <p className="muted">No projects yet. Create one to keep BPM, key, lyrics and notes together.</p>}
        <ul className="project-list">
          {projects.map((p) => (
            <li key={p.id} className={p.id === activeId ? "active" : ""} onClick={() => onSelect(p.id)}>
              <div>
                <strong>{p.name}</strong>
                <span className="muted small">{[p.artist, p.genre].filter(Boolean).join(" · ")}</span>
              </div>
              <div className="tags">
                {p.bpm && <span className="tag">{Math.round(p.bpm)} BPM</span>}
                {p.key && <span className="tag">{p.key} {p.scale?.replace("_", " ")}</span>}
                <span className={`tag status-${p.status}`}>{p.status}</span>
              </div>
            </li>
          ))}
        </ul>
      </Card>
      <Card title={active ? `Edit · ${active.name}` : "New project"}>
        <div className="form">
          <Field label="Name"><input value={form.name ?? ""} onChange={(e) => set("name", e.target.value)} placeholder="Không còn ai ở lại" /></Field>
          <div className="row">
            <Field label="Artist"><input value={form.artist ?? ""} onChange={(e) => set("artist", e.target.value)} /></Field>
            <Field label="Genre"><input value={form.genre ?? ""} onChange={(e) => set("genre", e.target.value)} /></Field>
          </div>
          <div className="row">
            <Field label="BPM"><input type="number" min={30} max={300} value={form.bpm ?? ""} onChange={(e) => set("bpm", e.target.value ? Number(e.target.value) : null)} /></Field>
            <Field label="Key">
              <select value={form.key ?? ""} onChange={(e) => set("key", e.target.value || null)}>
                <option value="">—</option>
                {KEYS.map((k) => <option key={k}>{k}</option>)}
              </select>
            </Field>
            <Field label="Scale">
              <select value={form.scale ?? ""} onChange={(e) => set("scale", (e.target.value || null) as ProjectInput["scale"])}>
                <option value="">—</option>
                {SCALES.map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
              </select>
            </Field>
            <Field label="Status">
              <select value={form.status ?? "idea"} onChange={(e) => set("status", e.target.value as ProjectInput["status"])}>
                {STATUSES.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Notes"><textarea rows={5} value={form.notes ?? ""} onChange={(e) => set("notes", e.target.value)} placeholder="References, mood, arrangement ideas…" /></Field>
          <ErrorBox error={error} />
          <div className="row end">
            {active && <button className="danger" onClick={remove}>Delete</button>}
            <button className="primary" disabled={saving || !form.name?.trim()} onClick={save}>{saving ? "Saving…" : active ? "Save changes" : "Create project"}</button>
          </div>
          {active?.lyrics && <p className="muted small">Lyrics saved: {active.lyrics.split("\n").filter(Boolean).length} lines (edit in the Lyrics tab).</p>}
        </div>
      </Card>
    </div>
  );
}
