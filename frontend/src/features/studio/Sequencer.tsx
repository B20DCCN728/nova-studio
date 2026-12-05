import { useTranslation } from "react-i18next";

import { cn } from "../../lib/cn";
import { STEPS, TRACKS, type Pattern, type Track } from "./presets";

interface SequencerProps {
  pattern: Pattern;
  current: number;
  colorVar: string;
  onToggle: (track: Track, step: number) => void;
}

/** Lưới 4 nhạc cụ × 16 bước; bước đang phát sáng lên theo nhịp. */
export function Sequencer({ pattern, current, colorVar, onToggle }: SequencerProps) {
  const { t } = useTranslation();
  return (
    <div role="grid" aria-label={t("studio.sequencer")} className="flex flex-col gap-1.5">
      {TRACKS.map((track) => (
        <div role="row" key={track} className="flex items-center gap-2">
          <span role="rowheader" className="nova-data w-14 shrink-0 text-[11px] uppercase text-muted">
            {t(`studio.tracks.${track}`)}
          </span>
          <div className="grid flex-1 grid-cols-16 gap-1">
            {Array.from({ length: STEPS }, (_, step) => {
              const on = pattern[track][step];
              const playing = step === current;
              return (
                <button
                  key={step}
                  type="button"
                  role="gridcell"
                  aria-pressed={on}
                  aria-label={t("studio.step", { track: t(`studio.tracks.${track}`), step: step + 1 })}
                  onClick={() => onToggle(track, step)}
                  className={cn(
                    "h-7 cursor-pointer border transition-[background-color,box-shadow,transform] duration-75",
                    step % 4 === 0 ? "border-line" : "border-line/50",
                    on ? "nova-step-on" : "bg-surface-2 hover:bg-surface-1",
                    playing && "nova-step-playing",
                  )}
                  style={{ ["--step-color" as string]: `var(${colorVar})` }}
                />
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
