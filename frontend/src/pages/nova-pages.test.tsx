import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BeatsPage } from "./Beats";
import { ModelsPage } from "./Models";

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
}

function withQuery(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{ui}</QueryClientProvider>;
}

afterEach(() => vi.unstubAllGlobals());

describe("ModelsPage", () => {
  it("hiện trạng thái khoá, lưu khoá mới qua PUT và không hiển thị lại giá trị", async () => {
    let configured = false;
    const calls: { url: string; method: string; body?: string }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ url, method: init?.method ?? "GET", body: init?.body as string | undefined });
        if (url.endsWith("/secrets/anthropic") && init?.method === "PUT") {
          configured = true;
          return new Response(null, { status: 204 });
        }
        if (url.endsWith("/secrets")) return json([{ provider: "anthropic", configured, source: configured ? "keyring" : null }]);
        if (url.endsWith("/llm/models"))
          return json([
            {
              id: "claude-haiku-5-5", provider: "anthropic", label: "Claude Haiku 5.5", tier: "fast",
              capabilities: [], context_window: null, price_input: 1, price_output: 5, local: false, available: configured,
            },
          ]);
        return json({}, 404);
      }),
    );
    render(<ModelsPage />);
    expect(await screen.findByText("Chưa có khoá")).toBeInTheDocument();
    expect(screen.getByText("Thiếu khoá")).toBeInTheDocument();

    const input = screen.getByLabelText("Khoá API anthropic");
    fireEvent.change(input, { target: { value: "sk-ant-test-0123456789" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));

    expect(await screen.findByText(/Đã có khoá/)).toBeInTheDocument();
    expect(screen.getByText("Sẵn sàng")).toBeInTheDocument();
    expect(input).toHaveValue("");
    const put = calls.find((c) => c.method === "PUT");
    expect(put?.url).toBe("/api/v1/secrets/anthropic");
    expect(JSON.parse(put?.body ?? "{}")).toEqual({ value: "sk-ant-test-0123456789" });
  });
});

describe("BeatsPage", () => {
  it("đổi dòng nhạc nạp mẫu beat + BPM, bấm ô để bật/tắt, đếm âm tiết lời", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json([])));
    render(withQuery(<BeatsPage />));

    expect(screen.getByRole("button", { name: /Hip-hop/ })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: /Drill/ }));
    expect(screen.getByRole("button", { name: /Drill/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText("BPM")).toHaveValue("142");

    fireEvent.click(screen.getByRole("button", { name: "Xoá hết" }));
    const cell = screen.getByRole("gridcell", { name: "Kick bước 1" });
    expect(cell).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(cell);
    expect(cell).toHaveAttribute("aria-pressed", "true");

    fireEvent.change(screen.getByLabelText("Lời bài hát"), { target: { value: "một hai ba bốn" } });
    await waitFor(() => expect(screen.getByLabelText("Số âm tiết mỗi dòng")).toHaveTextContent("4"));
    expect(screen.getByRole("button", { name: "Lưu vào dự án" })).toBeDisabled();
  });
});
