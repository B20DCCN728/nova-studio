import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import "../i18n";
import { PRESETS } from "../features/studio/presets";
import { Studio } from "./Studio";

vi.stubGlobal("fetch", vi.fn(async () => new Response("[]")));

describe("Studio", () => {
  it("đổi dòng nhạc nạp BPM và beat của preset", () => {
    render(<Studio />);
    expect(screen.getByRole("slider", { name: "BPM" })).toHaveValue(String(PRESETS.hiphop.bpm));
    fireEvent.click(screen.getByRole("button", { name: /V-pop/ }));
    expect(screen.getByRole("slider", { name: "BPM" })).toHaveValue(String(PRESETS.vpop.bpm));
    const kicks = screen.getAllByRole("gridcell", { name: /^Kick bước/ });
    expect(kicks.map((c) => c.getAttribute("aria-pressed") === "true")).toEqual(PRESETS.vpop.pattern.kick);
  });

  it("bật/tắt ô beat và xoá hết", () => {
    render(<Studio />);
    const cell = screen.getByRole("gridcell", { name: "Snare bước 2" });
    expect(cell).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(cell);
    expect(cell).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Xoá hết" }));
    expect(screen.getAllByRole("gridcell").every((c) => c.getAttribute("aria-pressed") === "false")).toBe(true);
  });

  it("đếm âm tiết lời và chuyển sang tab trợ lý AI", () => {
    render(<Studio />);
    expect(screen.getByLabelText("Số âm tiết mỗi dòng")).toHaveTextContent("§");
    fireEvent.change(screen.getByLabelText("Lời bài hát"), { target: { value: "một hai ba" } });
    expect(screen.getByLabelText("Số âm tiết mỗi dòng")).toHaveTextContent("3");
    fireEvent.click(screen.getByRole("tab", { name: "Trợ lý AI" }));
    expect(screen.getByLabelText("Tin nhắn")).toBeInTheDocument();
  });
});
