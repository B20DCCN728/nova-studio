import type { ReactNode } from "react";

/** Bốn góc chữ L "khóa" vào đối tượng đang chọn. */
export function CornerBrackets({ active, children }: { active: boolean; children: ReactNode }) {
  return (
    <div className="relative inline-block p-2" data-selected={active}>
      {children}
      {active &&
        ["tl", "tr", "bl", "br"].map((corner) => (
          <span key={corner} aria-hidden="true" className={`nova-bracket nova-bracket-${corner}`} />
        ))}
    </div>
  );
}
