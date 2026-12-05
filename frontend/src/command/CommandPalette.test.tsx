import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";

import "../i18n";
import { ThemeProvider } from "../theme/ThemeContext";
import { CommandPalette } from "./CommandPalette";

function Location() {
  return <output data-testid="path">{useLocation().pathname}</output>;
}

const setup = () =>
  render(
    <ThemeProvider>
      <MemoryRouter>
        <CommandPalette />
        <input aria-label="ô nhập" />
        <Location />
      </MemoryRouter>
    </ThemeProvider>,
  );

const openPalette = () => fireEvent.keyDown(window, { key: "k", ctrlKey: true });

describe("CommandPalette", () => {
  beforeEach(() => localStorage.clear());

  it("mở bằng Ctrl+K, lọc và mở trang bằng Enter", () => {
    setup();
    openPalette();
    const input = screen.getByRole("combobox");
    fireEvent.change(input, { target: { value: "Studio" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.getByTestId("path")).toHaveTextContent("/studio");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("chạy lệnh đổi giao diện", () => {
    setup();
    openPalette();
    fireEvent.click(screen.getByText("Giao diện: Sáng"));
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("phím ? mở bảng phím tắt", () => {
    setup();
    fireEvent.keyDown(window, { key: "?" });
    expect(screen.getByRole("dialog", { name: "Phím tắt" })).toBeInTheDocument();
  });

  it("không bắt phím ? khi đang gõ", () => {
    setup();
    fireEvent.keyDown(screen.getByLabelText("ô nhập"), { key: "?" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
