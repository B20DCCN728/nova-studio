import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "../components/Button";
import { useReducedMotion } from "./useReducedMotion";

export const BOOT_KEY = "nova.boot.day";
export const BOOT_DURATION = 1800;

const today = () => new Date().toLocaleDateString("en-CA");

/**
 * Chuỗi khởi động khi mở studio: chỉ lần đầu trong ngày, bỏ qua được (Esc hoặc nút),
 * không chặn thao tác (lớp phủ không nhận chuột).
 */
export function BootSequence() {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const [active, setActive] = useState(() => localStorage.getItem(BOOT_KEY) !== today());
  const finish = useCallback(() => {
    localStorage.setItem(BOOT_KEY, today());
    setActive(false);
  }, []);

  useEffect(() => {
    if (!active || reduced) return;
    const timer = setTimeout(finish, BOOT_DURATION);
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && finish();
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
    };
  }, [active, reduced, finish]);

  if (!active || reduced) return null;

  return (
    <div
      data-testid="boot"
      className="nova-boot pointer-events-none fixed inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-bg/95"
    >
      <svg width="120" height="120" viewBox="0 0 100 100" fill="none" aria-hidden="true">
        <path
          className="nova-draw"
          d="M18 88V12l64 76V12"
          pathLength="1"
          stroke="var(--nova-accent)"
          strokeWidth="3"
        />
      </svg>
      <ul className="nova-data m-0 list-none p-0 text-[12px] text-muted">
        {["engine", "models", "studio"].map((line, index) => (
          <li key={line} className="nova-enter" style={{ animationDelay: `${index * 350}ms` }}>
            &gt; {t(`motion.boot.${line}`)}
          </li>
        ))}
      </ul>
      <Button className="pointer-events-auto" onClick={finish}>
        {t("motion.skip")}
      </Button>
    </div>
  );
}
