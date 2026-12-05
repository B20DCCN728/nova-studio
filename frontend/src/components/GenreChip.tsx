import { useTranslation } from "react-i18next";

import type { Genre } from "../genre/genres";
import { cn } from "../lib/cn";

/** Nhãn dòng nhạc: màu chữ theo token `--nova-genre-*`, đạt AA trên mọi theme. */
export function GenreChip({ genre, active, className }: { genre: Genre; active?: boolean; className?: string }) {
  const { t } = useTranslation();
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-2.5 py-0.5 text-[12px] font-semibold",
        active && "nova-glow",
        className,
      )}
      style={{ color: `var(--nova-genre-${genre})` }}
    >
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {t(`genre.${genre}`)}
    </span>
  );
}
