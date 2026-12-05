import { useEffect, useState } from "react";
import { api, type AgentInfo, type AgentRunResponse, type Project, type ProviderStatus } from "../api";
import { Card, ErrorBox } from "../components/ui";

interface Turn {
  agent: string;
  prompt: string;
  response?: AgentRunResponse;
  error?: string;
}

export function AgentsPanel({ active }: { active: Project | null }) {
  const [agents, setAgents] = useState<AgentInfo[]>([]);
  const [provider, setProvider] = useState<ProviderStatus | null>(null);
  const [selected, setSelected] = useState("songwriter");
  const [prompt, setPrompt] = useState("");
  const [useProject, setUseProject] = useState(true);
  const [busy, setBusy] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.agents().then((r) => { setAgents(r.agents); setProvider(r.provider); }).catch((e: Error) => setError(e.message));
  }, []);

  const agent = agents.find((a) => a.id === selected);

  async function run() {
    if (!prompt.trim()) return;
    setBusy(true);
    const turn: Turn = { agent: selected, prompt };
    try {
      turn.response = await api.runAgent(selected, prompt, useProject && active ? active.id : null);
      setPrompt("");
    } catch (e) {
      turn.error = (e as Error).message;
    } finally {
      setTurns((t) => [turn, ...t]);
      setBusy(false);
    }
  }

  return (
    <div className="grid sidebar">
      <Card title="Agents">
        {provider && (
          <div className={`provider ${provider.enabled ? "on" : "off"}`}>
            {provider.enabled ? `Connected · ${provider.model}` : "Disabled: set OPENAI_API_KEY in .env and restart the API"}
          </div>
        )}
        <ul className="agent-list">
          {agents.map((a) => (
            <li key={a.id} className={a.id === selected ? "active" : ""} onClick={() => setSelected(a.id)}>
              <strong>{a.name}</strong>
              <span className="muted small">{a.role}</span>
            </li>
          ))}
        </ul>
        <ErrorBox error={error} />
      </Card>
      <div className="stack">
        <Card title={agent ? `${agent.name} — ${agent.description}` : "Agent"}>
          <textarea rows={5} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder={agent?.example ?? "Ask something…"}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void run(); }} />
          <div className="row between">
            <label className="check">
              <input type="checkbox" checked={useProject} disabled={!active} onChange={(e) => setUseProject(e.target.checked)} />
              {active ? `Include project “${active.name}” (BPM, key, lyrics, notes)` : "Select a project to include its context"}
            </label>
            <div className="row">
              {agent?.example && <button className="ghost" onClick={() => setPrompt(agent.example)}>Use example</button>}
              <button className="primary" disabled={busy || !prompt.trim() || !provider?.enabled} onClick={run}>{busy ? "Thinking…" : "Run (Ctrl+Enter)"}</button>
            </div>
          </div>
          <p className="muted small">Agents are assistants, not final judges. Requests go to your configured provider and may incur charges.</p>
        </Card>
        {turns.map((t, i) => (
          <Card key={i} title={`${agents.find((a) => a.id === t.agent)?.name ?? t.agent}`} actions={t.response && <span className="muted small">{t.response.model}</span>}>
            <p className="prompt-echo">{t.prompt}</p>
            {t.error ? <ErrorBox error={t.error} /> : <div className="agent-output">{t.response?.content}</div>}
          </Card>
        ))}
      </div>
    </div>
  );
}
