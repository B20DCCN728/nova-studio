import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { fetchModels, streamChat, type ChatMessage, type ModelInfo, type StreamUsage, type Task } from "./api";

interface Turn extends ChatMessage {
  model?: string;
}

const TASKS: { id: Task; label: string }[] = [
  { id: "chat", label: "Trò chuyện" },
  { id: "rhyme", label: "Gợi ý vần" },
  { id: "line", label: "Viết câu" },
  { id: "full_song", label: "Viết cả bài" },
];
const AUTO = "auto";
const keyOf = (m: ModelInfo) => `${m.provider}/${m.id}`;

export function formatCost(usd: number | null): string {
  if (usd === null) return "—";
  if (usd === 0) return "$0";
  return usd < 0.01 ? `$${usd.toFixed(4)}` : `$${usd.toFixed(2)}`;
}

/**
 * Trò chuyện với mọi model (API hoặc local). Gửi toàn bộ lịch sử mỗi lượt nên đổi model
 * giữa chừng vẫn giữ ngữ cảnh. `systemPrompt` gắn ngữ cảnh bài đang viết.
 */
export function ChatPanel({ systemPrompt, compact = false }: { systemPrompt?: string; compact?: boolean }) {
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [modelsError, setModelsError] = useState(false);
  const [selected, setSelected] = useState(AUTO);
  const [task, setTask] = useState<Task>("chat");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [totals, setTotals] = useState({ input: 0, output: 0, cost: 0, unknownCost: false });
  const abort = useRef<AbortController | null>(null);
  const list = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchModels(controller.signal)
      .then(setModels)
      .catch(() => {
        if (!controller.signal.aborted) setModelsError(true);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    list.current?.scrollTo?.({ top: list.current.scrollHeight });
  }, [turns]);

  const byProvider = useMemo(() => {
    const groups = new Map<string, ModelInfo[]>();
    for (const m of models) groups.set(m.provider, [...(groups.get(m.provider) ?? []), m]);
    return [...groups.entries()];
  }, [models]);
  const labels = useMemo(() => new Map(models.map((m) => [keyOf(m), m.label])), [models]);

  function addUsage(u: StreamUsage) {
    setTotals((p) => ({
      input: p.input + u.input_tokens,
      output: p.output + u.output_tokens,
      cost: p.cost + (u.cost_usd ?? 0),
      unknownCost: p.unknownCost || u.cost_usd === null,
    }));
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    const content = draft.trim();
    if (!content || busy) return;
    const history: ChatMessage[] = [
      ...turns.map(({ role, content: c }) => ({ role, content: c })),
      { role: "user", content },
    ];
    setTurns([...history, { role: "assistant", content: "" }]);
    setDraft("");
    setError(null);
    setBusy(true);
    const controller = new AbortController();
    abort.current = controller;
    const pinned = models.find((m) => keyOf(m) === selected);
    const update = (fn: (last: Turn) => Turn) =>
      setTurns((prev) => [...prev.slice(0, -1), fn(prev[prev.length - 1])]);
    try {
      await streamChat(
        {
          task,
          messages: systemPrompt ? [{ role: "system", content: systemPrompt }, ...history] : history,
          model: pinned ? { provider: pinned.provider, id: pinned.id } : null,
        },
        (ev) => {
          if (ev.event === "model") update((t) => ({ ...t, model: `${ev.data.provider}/${ev.data.model}` }));
          else if (ev.event === "delta") update((t) => ({ ...t, content: t.content + ev.data.text }));
          else if (ev.event === "end") addUsage(ev.data);
          else setError(ev.data.message);
        },
        controller.signal,
      );
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      abort.current = null;
    }
  }

  return (
    <div className={`chat ${compact ? "compact" : ""}`}>
      <div className="row">
        <label className="field">
          <span>Model</span>
          <select value={selected} onChange={(e) => setSelected(e.target.value)}>
            <option value={AUTO}>Tự động (theo tác vụ)</option>
            {byProvider.map(([provider, items]) => (
              <optgroup key={provider} label={provider}>
                {items.map((m) => (
                  <option key={keyOf(m)} value={keyOf(m)} disabled={!m.available}>
                    {m.label}
                    {m.available ? "" : " — chưa có khoá"}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Tác vụ</span>
          <select value={task} onChange={(e) => setTask(e.target.value as Task)}>
            {TASKS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <output aria-label="Token và chi phí phiên này" className="mono small muted chat-meter">
        {totals.input} vào / {totals.output} ra · {formatCost(totals.cost)}
        {totals.unknownCost ? "+" : ""}
      </output>
      {modelsError && (
        <div className="error" role="alert">
          Không tải được danh sách model. Backend có đang chạy?
        </div>
      )}
      <ol ref={list} aria-live="polite" className="chat-log">
        {turns.map((turn, i) => (
          <li key={i} className={`bubble ${turn.role}`}>
            {turn.model && <span className="bubble-model mono small">{labels.get(turn.model) ?? turn.model}</span>}
            {turn.content || (busy && i === turns.length - 1 ? "…" : "")}
          </li>
        ))}
        {turns.length === 0 && <li className="muted small">Hỏi về vần, flow, ý tưởng bài hát… Ctrl+Enter để gửi.</li>}
      </ol>
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      <form onSubmit={send} className="chat-form">
        <textarea
          aria-label="Tin nhắn"
          value={draft}
          rows={compact ? 2 : 3}
          placeholder="Nhắn cho trợ lý…"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) e.currentTarget.form?.requestSubmit();
          }}
        />
        <div className="stack">
          <button className="primary" type="submit" disabled={busy || !draft.trim()}>
            Gửi
          </button>
          {busy && (
            <button type="button" onClick={() => abort.current?.abort()}>
              Dừng
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
