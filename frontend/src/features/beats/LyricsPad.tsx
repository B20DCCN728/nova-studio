import { useMemo } from "react";
import { analyzeLyrics, songSeconds } from "./lyrics";

/** Mỗi dòng = một ô nhịp; cột phải đếm âm tiết, tô màu theo độ vừa flow của dòng nhạc. */
export function LyricsPad({ value, onChange, syllablesPerBar, bpm }: {
  value: string;
  onChange: (value: string) => void;
  syllablesPerBar: [number, number];
  bpm: number;
}) {
  const lines = useMemo(() => analyzeLyrics(value, syllablesPerBar), [value, syllablesPerBar]);
  const bars = lines.filter((l) => l.kind === "lyric").length;
  const seconds = Math.round(songSeconds(lines, bpm));
  const fitLabel = { short: "Hơi ngắn so với flow", ok: "Vừa flow", long: "Dài, phải rap nhanh" };

  return (
    <div className="lyrics-pad-wrap">
      <p className="muted small">
        Mỗi dòng là một ô nhịp. Gợi ý {syllablesPerBar[0]}–{syllablesPerBar[1]} âm tiết; dùng [Verse], [Hook] để chia đoạn.
      </p>
      <div className="lyrics-pad">
        <textarea
          aria-label="Lời bài hát"
          spellCheck={false}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={Math.max(12, lines.length + 1)}
        />
        <ol aria-label="Số âm tiết mỗi dòng">
          {lines.map((line, i) => (
            <li key={i} className={line.fit ? `fit-${line.fit}` : "muted"} title={line.fit ? fitLabel[line.fit] : undefined}>
              {line.kind === "lyric" ? line.syllables : line.kind === "section" ? "§" : ""}
            </li>
          ))}
        </ol>
      </div>
      <p className="mono small muted">{bars} ô nhịp · ~{seconds} giây</p>
    </div>
  );
}
