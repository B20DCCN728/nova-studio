import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import "../../i18n";
import type { ModelInfo } from "../../lib/api";
import { Assistant, formatCost } from "./Assistant";

const MODELS: ModelInfo[] = [
  model("claude-opus-5-5", "anthropic", "Claude Opus 5.5", true, 4, 20),
  model("gpt-5", "openai", "GPT-5", false, null, null),
  model("qwen3:1.7b", "ollama", "Qwen3 1.7B (local)", true, 0, 0),
];

function model(
  id: string,
  provider: string,
  label: string,
  available: boolean,
  price_input: number | null,
  price_output: number | null,
): ModelInfo {
  return {
    id, provider, label, available, price_input, price_output,
    tier: "balanced", capabilities: ["stream"], context_window: null, local: provider === "ollama",
  };
}

function sse(events: [string, unknown][]): Response {
  const text = events.map(([e, d]) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`).join("");
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(text));
      controller.close();
    },
  });
  return new Response(body, { headers: { "content-type": "text/event-stream" } });
}

function mockFetch() {
  const bodies: { model: unknown; messages: { role: string; content: string }[] }[] = [];
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith("/llm/models")) return new Response(JSON.stringify(MODELS));
    const body = JSON.parse(String(init?.body));
    bodies.push(body);
    const answering = body.model ? `${body.model.provider}/${body.model.id}` : "ollama/qwen3:1.7b";
    const [provider, id] = answering.split("/");
    return sse([
      ["model", { provider, model: id }],
      ["delta", { text: `trả lời ${bodies.length}` }],
      ["end", { input_tokens: 10, output_tokens: 5, cost_usd: provider === "anthropic" ? 0.0002 : 0, stop_reason: "stop" }],
    ]);
  });
  vi.stubGlobal("fetch", fetchMock);
  return bodies;
}

async function say(text: string) {
  fireEvent.change(screen.getByLabelText("Tin nhắn"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Gửi" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Gửi" })).toBeDisabled());
  await waitFor(() => expect(screen.queryByRole("button", { name: "Dừng" })).not.toBeInTheDocument());
}

afterEach(() => vi.unstubAllGlobals());

describe("Assistant", () => {
  it("liệt kê model theo nhà cung cấp, khoá model chưa có key", async () => {
    mockFetch();
    render(<Assistant />);
    const gpt = await screen.findByRole("option", { name: /GPT-5/ });
    expect(gpt).toBeDisabled();
    expect(screen.getByRole("option", { name: "Claude Opus 5.5" })).toBeEnabled();
  });

  it("đổi model giữa chừng vẫn gửi đủ lịch sử, cộng dồn token và chi phí", async () => {
    const bodies = mockFetch();
    render(<Assistant />);
    await screen.findByRole("option", { name: "Claude Opus 5.5" });

    await say("vần với mưa");
    expect(await screen.findByText("trả lời 1")).toBeInTheDocument();
    expect(screen.getByText("Qwen3 1.7B (local)", { selector: "span" })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Model"), { target: { value: "anthropic/claude-opus-5-5" } });
    await say("thêm vần nữa");
    expect(await screen.findByText("trả lời 2")).toBeInTheDocument();

    expect(bodies[1].model).toEqual({ provider: "anthropic", id: "claude-opus-5-5" });
    expect(bodies[1].messages).toEqual([
      { role: "user", content: "vần với mưa" },
      { role: "assistant", content: "trả lời 1" },
      { role: "user", content: "thêm vần nữa" },
    ]);
    expect(screen.getByLabelText("Token và chi phí phiên này")).toHaveTextContent("20 vào / 10 ra · $0.0002");
  });
});

describe("formatCost", () => {
  it("định dạng theo độ lớn", () => {
    expect([formatCost(null), formatCost(0), formatCost(0.00012), formatCost(1.234)]).toEqual([
      "—", "$0", "$0.0001", "$1.23",
    ]);
  });
});
