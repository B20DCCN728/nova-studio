import { act, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import "../i18n";
import { BOOT_DURATION, BOOT_KEY, BootSequence } from "./BootSequence";
import { CountUp } from "./CountUp";
import { DecryptText } from "./DecryptText";

function preferReducedMotion(matches: boolean) {
  vi.stubGlobal("matchMedia", () => ({
    matches,
    addEventListener() {},
    removeEventListener() {},
  }));
}

describe("motion", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "requestAnimationFrame", "cancelAnimationFrame", "performance"] });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  describe("khi cho phép animation", () => {
    beforeEach(() => preferReducedMotion(false));

    it("boot sequence tự đóng trong ≤ 1.8s và chỉ chạy một lần mỗi ngày", () => {
      expect(BOOT_DURATION).toBeLessThanOrEqual(1800);
      const first = render(<BootSequence />);
      expect(screen.getByTestId("boot")).toBeInTheDocument();
      act(() => void vi.advanceTimersByTime(BOOT_DURATION));
      expect(screen.queryByTestId("boot")).not.toBeInTheDocument();
      expect(localStorage.getItem(BOOT_KEY)).not.toBeNull();
      first.unmount();
      render(<BootSequence />);
      expect(screen.queryByTestId("boot")).not.toBeInTheDocument();
    });

    it("count-up kết thúc ở giá trị đích", () => {
      render(<CountUp value={1234} />);
      expect(screen.queryByText("1.234")).not.toBeInTheDocument();
      act(() => void vi.advanceTimersByTime(600));
      expect(screen.getByText("1.234")).toBeInTheDocument();
    });

    it("decrypt kết thúc ở chữ thật", () => {
      const { container } = render(<DecryptText text="BÍ MẬT 42" />);
      const visible = () => container.querySelector("[aria-hidden]")!.textContent;
      expect(visible()).not.toBe("BÍ MẬT 42");
      act(() => void vi.advanceTimersByTime(400));
      expect(visible()).toBe("BÍ MẬT 42");
    });
  });

  describe("khi prefers-reduced-motion", () => {
    beforeEach(() => preferReducedMotion(true));

    it("tắt boot sequence", () => {
      render(<BootSequence />);
      expect(screen.queryByTestId("boot")).not.toBeInTheDocument();
    });

    it("count-up và decrypt hiện ngay giá trị cuối", () => {
      const { container } = render(
        <>
          <CountUp value={1234} />
          <DecryptText text="BÍ MẬT" />
        </>,
      );
      expect(screen.getByText("1.234")).toBeInTheDocument();
      expect(container.querySelector("[aria-hidden]")).toHaveTextContent("BÍ MẬT");
    });

    it("CSS tắt các animation lặp", () => {
      const css = readFileSync("src/styles/app.css", "utf-8");
      const block = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
      expect(block).toMatch(/\.nova-flash, \.nova-scan \{ animation: none; \}/);
      expect(block).toMatch(/\.nova-beam::before, \.nova-pulse \{ animation: none; \}/);
    });
  });
});
