import { API_BASE } from "../../api";

export type Role = "system" | "user" | "assistant";
export type Task = "rhyme" | "line" | "full_song" | "analysis" | "chat";

export interface ModelInfo {
  id: string;
  provider: string;
  label: string;
  tier: "fast" | "balanced" | "strong";
  capabilities: string[];
  context_window: number | null;
  price_input: number | null;
  price_output: number | null;
  local: boolean;
  available: boolean;
}

export interface ChatMessage {
  role: Role;
  content: string;
}

export interface ModelRef {
  provider: string;
  id: string;
}

export interface StreamRequest {
  task: Task;
  messages: ChatMessage[];
  model?: ModelRef | null;
  allow_fallback?: boolean;
  max_tokens?: number;
}

export interface StreamUsage {
  input_tokens: number;
  output_tokens: number;
  cost_usd: number | null;
  stop_reason: string | null;
}

export type StreamEvent =
  | { event: "model"; data: { provider: string; model: string } }
  | { event: "delta"; data: { text: string } }
  | { event: "end"; data: StreamUsage }
  | { event: "error"; data: { message: string } };

export async function fetchModels(signal?: AbortSignal): Promise<ModelInfo[]> {
  const response = await fetch(`${API_BASE}/llm/models`, { signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()) as ModelInfo[];
}

/** Tách luồng SSE thành sự kiện; trả phần dư chưa trọn một sự kiện. */
export function parseSSE(buffer: string): { events: StreamEvent[]; rest: string } {
  const blocks = buffer.replace(/\r\n/g, "\n").split("\n\n");
  const rest = blocks.pop() ?? "";
  const events: StreamEvent[] = [];
  for (const block of blocks) {
    let event = "message";
    const data: string[] = [];
    for (const line of block.split("\n")) {
      if (line.startsWith("event:")) event = line.slice(6).trim();
      else if (line.startsWith("data:")) data.push(line.slice(5).trimStart());
    }
    if (data.length) events.push({ event, data: JSON.parse(data.join("\n")) } as StreamEvent);
  }
  return { events, rest };
}

export async function streamChat(
  body: StreamRequest,
  onEvent: (event: StreamEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch(`${API_BASE}/llm/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok || !response.body) {
    const detail = await response.json().catch(() => null);
    const message = (detail as { detail?: unknown } | null)?.detail;
    throw new Error(typeof message === "string" ? message : `HTTP ${response.status}`);
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    const parsed = parseSSE(buffer + value);
    buffer = parsed.rest;
    parsed.events.forEach(onEvent);
  }
  parseSSE(buffer + "\n\n").events.forEach(onEvent);
}

export interface SecretStatus {
  provider: string;
  configured: boolean;
  source: string | null;
}

export async function fetchSecrets(): Promise<SecretStatus[]> {
  const response = await fetch(`${API_BASE}/secrets`);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()) as SecretStatus[];
}

async function failure(response: Response): Promise<Error> {
  const body = (await response.json().catch(() => null)) as { detail?: unknown } | null;
  return new Error(typeof body?.detail === "string" ? body.detail : `HTTP ${response.status}`);
}

/** Gửi khoá lên backend (lưu vào keychain hệ điều hành); không bao giờ đọc lại được giá trị. */
export async function saveSecret(provider: string, value: string): Promise<void> {
  const response = await fetch(`${API_BASE}/secrets/${provider}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ value }),
  });
  if (!response.ok) throw await failure(response);
}

export async function deleteSecret(provider: string): Promise<void> {
  const response = await fetch(`${API_BASE}/secrets/${provider}`, { method: "DELETE" });
  if (!response.ok) throw await failure(response);
}
