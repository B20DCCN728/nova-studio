import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "../../components/Button";
import { Panel } from "../../components/Panel";
import {
  fetchModels,
  streamChat,
  type ChatMessage,
  type ModelInfo,
  type StreamUsage,
  type Task,
} from "../../lib/api";
import { cn } from "../../lib/cn";

interface Turn extends ChatMessage {
  model?: string;
}

const TASKS: Task[] = ["chat", "rhyme", "line", "full_song"];
const AUTO = "auto";

function modelKey(model: ModelInfo): string {
  return `${model.provider}/${model.id}`;
}

export function formatCost(usd: number | null): string {
  if (usd === null) return "—";
  if (usd === 0) return "$0";
  return usd < 0.01 ? `$${usd.toFixed(4)}` : `$${usd.toFixed(2)}`;
}

export function Assistant({ systemPrompt }: { systemPrompt?: string } = {}) {
  const { t } = useTranslation();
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

  useEffect(() => {
    const controller = new AbortController();
    fetchModels(controller.signal)
      .then(setModels)
      .catch(() => {
        if (!controller.signal.aborted) setModelsError(true);
      });
    return () => controller.abort();
  }, []);

  const byProvider = useMemo(() => {
    const groups = new Map<string, ModelInfo[]>();
    for (const model of models) groups.set(model.provider, [...(groups.get(model.provider) ?? []), model]);
    return [...groups.entries()];
  }, [models]);

  const labels = useMemo(() => new Map(models.map((m) => [modelKey(m), m.label])), [models]);

  function addUsage(usage: StreamUsage) {
    setTotals((prev) => ({
      input: prev.input + usage.input_tokens,
      output: prev.output + usage.output_tokens,
      cost: prev.cost + (usage.cost_usd ?? 0),
      unknownCost: prev.unknownCost || usage.cost_usd === null,
    }));
  }

  async function send(event: FormEvent) {
    event.preventDefault();
    const content = draft.trim();
    if (!content || busy) return;
    // Gửi toàn bộ lịch sử mỗi lượt → đổi model giữa chừng vẫn giữ ngữ cảnh.
    const history: ChatMessage[] = [...turns.map(({ role, content: c }) => ({ role, content: c })), { role: "user", content }];
    setTurns([...history, { role: "assistant", content: "" }]);
    setDraft("");
    setError(null);
    setBusy(true);
    const controller = new AbortController();
    abort.current = controller;
    const pinned = models.find((m) => modelKey(m) === selected);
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
          if (ev.event === "model") update((last) => ({ ...last, model: `${ev.data.provider}/${ev.data.model}` }));
          else if (ev.event === "delta") update((last) => ({ ...last, content: last.content + ev.data.text }));
          else if (ev.event === "end") addUsage(ev.data);
          else setError(ev.data.message);
        },
        controller.signal,
      );
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
      abort.current = null;
    }
  }

  return (
    <Panel glass className="flex min-h-0 flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs text-muted">
          {t("assistant.model")}
          <select
            className="border border-line bg-surface-2 px-2 py-1 text-sm text-fg"
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
          >
            <option value={AUTO}>{t("assistant.auto")}</option>
            {byProvider.map(([provider, list]) => (
              <optgroup key={provider} label={provider}>
                {list.map((m) => (
                  <option key={modelKey(m)} value={modelKey(m)} disabled={!m.available}>
                    {m.label}
                    {m.available ? "" : ` — ${t("assistant.noKey")}`}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted">
          {t("assistant.task")}
          <select
            className="border border-line bg-surface-2 px-2 py-1 text-sm text-fg"
            value={task}
            onChange={(e) => setTask(e.target.value as Task)}
          >
            {TASKS.map((name) => (
              <option key={name} value={name}>
                {t(`assistant.tasks.${name}`)}
              </option>
            ))}
          </select>
        </label>
        <output
          aria-label={t("assistant.meter")}
          className="ml-auto font-mono text-xs text-muted"
        >
          {t("assistant.tokens", { input: totals.input, output: totals.output })} ·{" "}
          {formatCost(totals.cost)}
          {totals.unknownCost ? "+" : ""}
        </output>
      </div>

      {modelsError && <p role="alert" className="m-0 text-sm text-danger">{t("assistant.modelsError")}</p>}

      <ol aria-live="polite" className="m-0 flex max-h-[50vh] list-none flex-col gap-2 overflow-y-auto p-0">
        {turns.map((turn, index) => (
          <li
            key={index}
            className={cn(
              "whitespace-pre-wrap px-3 py-2 text-sm",
              turn.role === "user" ? "self-end bg-surface-2" : "panel-glow self-start",
            )}
          >
            {turn.model && (
              <span className="mb-1 block font-mono text-[11px] text-accent">
                {labels.get(turn.model) ?? turn.model}
              </span>
            )}
            {turn.content || (busy && index === turns.length - 1 ? "…" : "")}
          </li>
        ))}
      </ol>

      {error && <p role="alert" className="m-0 text-sm text-danger">{error}</p>}

      <form onSubmit={send} className="flex gap-2">
        <textarea
          aria-label={t("assistant.prompt")}
          className="min-h-16 flex-1 resize-y border border-line bg-surface-2 p-2 text-sm text-fg"
          placeholder={t("assistant.placeholder")}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) e.currentTarget.form?.requestSubmit();
          }}
        />
        <div className="flex flex-col gap-2">
          <Button variant="primary" type="submit" disabled={busy || !draft.trim()}>
            {t("assistant.send")}
          </Button>
          {busy && (
            <Button onClick={() => abort.current?.abort()}>{t("assistant.stop")}</Button>
          )}
        </div>
      </form>
    </Panel>
  );
}
