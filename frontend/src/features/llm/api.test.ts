import { describe, expect, it } from "vitest";

import { parseSSE } from "./api";

describe("parseSSE", () => {
  it("tách sự kiện và giữ lại phần chưa trọn", () => {
    const { events, rest } = parseSSE(
      'event: model\ndata: {"provider":"ollama","model":"qwen3:1.7b"}\n\nevent: delta\ndata: {"text":"Mưa "}\n\nevent: del',
    );
    expect(events).toEqual([
      { event: "model", data: { provider: "ollama", model: "qwen3:1.7b" } },
      { event: "delta", data: { text: "Mưa " } },
    ]);
    expect(rest).toBe("event: del");
  });

  it("chấp nhận CRLF", () => {
    expect(parseSSE('event: delta\r\ndata: {"text":"a"}\r\n\r\n').events).toHaveLength(1);
  });
});
