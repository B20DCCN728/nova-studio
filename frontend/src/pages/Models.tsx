import { useCallback, useEffect, useMemo, useState } from "react";
import { Card, ErrorBox } from "../components/ui";
import { ChatPanel } from "../features/llm/ChatPanel";
import { deleteSecret, fetchModels, fetchSecrets, saveSecret, type ModelInfo, type SecretStatus } from "../features/llm/api";
import { Page, PageHeader } from "./Page";

const PROVIDER_LABEL: Record<string, string> = {
  anthropic: "Anthropic (Claude)",
  openai: "OpenAI",
  gemini: "Google Gemini",
  deepseek: "DeepSeek",
  qwen: "Qwen (Alibaba)",
  dashscope: "Qwen (Alibaba DashScope)",
  openrouter: "OpenRouter",
};

function KeyRow({ status, onChanged }: { status: SecretStatus; onChanged: () => void }) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      setValue("");
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="key-row">
      <div>
        <strong>{PROVIDER_LABEL[status.provider] ?? status.provider}</strong>
        <span className={`chip ${status.configured ? "on" : ""}`}>
          {status.configured ? `Đã có khoá${status.source ? ` · ${status.source}` : ""}` : "Chưa có khoá"}
        </span>
      </div>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim()) void run(() => saveSecret(status.provider, value.trim()));
        }}
      >
        <input
          type="password"
          autoComplete="off"
          aria-label={`Khoá API ${status.provider}`}
          placeholder={status.configured ? "Nhập khoá mới để thay" : "Dán khoá API"}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <button className="primary" type="submit" disabled={busy || !value.trim()}>Lưu</button>
        {status.configured && status.source !== "env" && (
          <button type="button" className="danger" disabled={busy} onClick={() => void run(() => deleteSecret(status.provider))}>
            Xoá
          </button>
        )}
      </form>
      {error && <span className="error-inline" role="alert">{error}</span>}
    </li>
  );
}

/** Quản lý khoá API (lưu trong keychain hệ điều hành, không bao giờ trả về) và xem model sẵn sàng. */
export function ModelsPage() {
  const [secrets, setSecrets] = useState<SecretStatus[]>([]);
  const [models, setModels] = useState<ModelInfo[]>([]);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    Promise.all([fetchSecrets(), fetchModels()])
      .then(([s, m]) => {
        setSecrets(s);
        setModels(m);
        setError(null);
      })
      .catch((e: Error) => setError(`Không kết nối được backend: ${e.message}`));
  }, []);

  useEffect(reload, [reload]);

  const ready = useMemo(() => models.filter((m) => m.available).length, [models]);

  return (
    <Page>
      <div className="page-pad">
        <PageHeader title="Models & khoá API" subtitle={`${ready}/${models.length} model sẵn sàng · model local (Ollama) không cần khoá`} />
        <ErrorBox error={error} />
        <div className="grid models-grid">
          <Card title="Khoá API">
            <p className="muted small">Khoá được lưu trong keychain của máy, không ghi vào log và không bao giờ gửi lại về trình duyệt.</p>
            <ul className="key-list">
              {secrets.map((s) => <KeyRow key={s.provider} status={s} onChanged={reload} />)}
            </ul>
          </Card>
          <Card title="Model">
            <table className="lyric-table model-table">
              <thead>
                <tr><th>Model</th><th>Nhà cung cấp</th><th>Hạng</th><th>Giá / 1M token (vào · ra)</th><th>Trạng thái</th></tr>
              </thead>
              <tbody>
                {models.map((m) => (
                  <tr key={`${m.provider}/${m.id}`}>
                    <td><strong>{m.label}</strong><div className="mono small muted">{m.id}</div></td>
                    <td>{m.provider}{m.local ? " · local" : ""}</td>
                    <td>{m.tier}</td>
                    <td className="mono">{m.price_input !== null ? `$${m.price_input} · $${m.price_output ?? "?"}` : m.local ? "miễn phí" : "—"}</td>
                    <td><span className={`dot ${m.available ? "on" : "off"}`} /> {m.available ? "Sẵn sàng" : "Thiếu khoá"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
        <Card title="Thử nhanh">
          <ChatPanel />
        </Card>
      </div>
    </Page>
  );
}
