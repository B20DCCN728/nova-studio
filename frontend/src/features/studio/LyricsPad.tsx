import { useMemo } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "../../lib/cn";
import { analyzeLyrics, songSeconds } from "./lyrics";

interface LyricsPadProps {
  value: string;
  onChange: (value: string) => void;
  syllablesPerBar: [number, number];
  bpm: number;
}

const FIT_CLASS = { short: "text-warning", ok: "text-success", long: "text-danger" } as const;

/** Viết lời: mỗi dòng = một ô nhịp; cột phải đếm âm tiết và báo dài/ngắn so với flow gợi ý. */
export function LyricsPad({ value, onChange, syllablesPerBar, bpm }: LyricsPadProps) {
  const { t } = useTranslation();
  const lines = useMemo(() => analyzeLyrics(value, syllablesPerBar), [value, syllablesPerBar]);
  const seconds = Math.round(songSeconds(lines, bpm));
  const bars = lines.filter((l) => l.kind === "lyric").length;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <p className="m-0 text-xs text-muted">
        {t("studio.lyricsHint", { min: syllablesPerBar[0], max: syllablesPerBar[1] })}
      </p>
      <div className="flex min-h-72 flex-1 overflow-auto border border-line bg-surface-2 font-mono text-sm leading-6">
        <textarea
          aria-label={t("studio.lyrics")}
          spellCheck={false}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="min-h-full flex-1 resize-none overflow-hidden bg-transparent p-2 leading-6 text-fg outline-none"
          rows={Math.max(12, lines.length + 1)}
        />
        <ol aria-label={t("studio.syllables")} className="m-0 w-12 list-none border-l border-line p-2 text-right">
          {lines.map((line, i) => (
            <li
              key={i}
              className={cn("h-6 text-xs leading-6", line.fit ? FIT_CLASS[line.fit] : "text-muted")}
              title={line.fit ? t(`studio.fit.${line.fit}`) : undefined}
            >
              {line.kind === "lyric" ? line.syllables : line.kind === "section" ? "§" : ""}
            </li>
          ))}
        </ol>
      </div>
      <p className="nova-data m-0 text-xs text-muted">
        {t("studio.lyricsStats", { bars, seconds })}
      </p>
    </div>
  );
}
