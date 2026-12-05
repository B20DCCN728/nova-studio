import type { ReactNode } from "react";

import { cn } from "../lib/cn";

interface PanelProps {
  title?: string;
  glass?: boolean;
  /** Quầng sáng nhấn mạnh (tự tắt ở theme tương phản cao). */
  glow?: boolean;
  className?: string;
  children: ReactNode;
}

export function Panel({ title, glass, glow, className, children }: PanelProps) {
  return (
    <section
      className={cn("nova-panel", glass && "nova-panel-glass", glow && "nova-panel-glow", className)}
      aria-label={title}
    >
      <div className="nova-panel-body">
        {title && <h2 className="nova-label">{title}</h2>}
        {children}
      </div>
    </section>
  );
}
