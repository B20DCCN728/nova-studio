import { STEPS, TRACKS, type Pattern, type Track } from "./presets";

const TRACK_LABEL: Record<Track, string> = { kick: "Kick", snare: "Snare", hat: "Hi-hat", bass: "808" };

/** Lưới 4 nhạc cụ × 16 bước; bước đang phát loé sáng theo nhịp. */
export function BeatGrid({ pattern, current, color, onToggle }: {
  pattern: Pattern;
  current: number;
  color: string;
  onToggle: (track: Track, step: number) => void;
}) {
  return (
    <div role="grid" aria-label="Beat 16 bước" className="beat-grid" style={{ ["--step" as string]: color }}>
      {TRACKS.map((track) => (
        <div role="row" key={track} className="beat-row">
          <span role="rowheader" className="mono small muted upper">{TRACK_LABEL[track]}</span>
          <div className="beat-cells">
            {Array.from({ length: STEPS }, (_, step) => (
              <button
                key={step}
                type="button"
                role="gridcell"
                aria-pressed={pattern[track][step]}
                aria-label={`${TRACK_LABEL[track]} bước ${step + 1}`}
                onClick={() => onToggle(track, step)}
                className={[
                  "beat-cell",
                  step % 4 === 0 ? "downbeat" : "",
                  pattern[track][step] ? "on" : "",
                  step === current ? "now" : "",
                ].join(" ")}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
