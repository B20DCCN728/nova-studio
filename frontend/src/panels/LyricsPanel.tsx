import { useEffect, useMemo, useState } from "react";
import { api, type LyricsAnalysis, type Project } from "../api";
import { Card, ErrorBox, Stat } from "../components/ui";

const SAMPLE = `[Verse 1]
Đêm nay phố vắng chẳng còn ai bên mình
Ngồi đếm từng giọt mưa rơi trên hiên tình
Tin nhắn cuối cùng vẫn nằm im trong máy
Ánh đèn vàng hắt lên bức tường cũ ấy

[Hook]
Không còn ai ở lại
Chỉ còn ta với những đêm dài
Không còn ai ở lại
Gió mang tên em đi xa mãi`;

const TAIL_COLORS = ["#38f2c4", "#f778ba", "#ffc400", "#a371f7", "#58a6ff", "#ff7b72", "#7ee787", "#d2a8ff"];

export function LyricsPanel({ active, onSaveToProject }: { active: Project | null; onSaveToProject: (patch: Partial<Project>) => Promise<void> }) {
  const [text, setText] = useState(active?.lyrics ?? SAMPLE);
  const [result, setResult] = useState<LyricsAnalysis | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (active?.lyrics) setText(active.lyrics);
  }, [active?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!text.trim()) {
      setResult(null);
      return;
    }
    const t = setTimeout(() => {
      api.analyzeLyrics(text).then((r) => { setResult(r); setError(null); }).catch((e: Error) => setError(e.message));
    }, 350);
    return () => clearTimeout(t);
  }, [text]);

  const tailColor = useMemo(() => {
    const m = new Map<string, string>();
    result?.rhyme_groups.forEach((g, i) => m.set(g.tail, TAIL_COLORS[i % TAIL_COLORS.length]));
    return m;
  }, [result]);

  return (
    <div className="grid two">
      <Card
        title="Lyrics"
        actions={active && (
          <button className="ghost" onClick={async () => { await onSaveToProject({ lyrics: text }); setSaved(true); setTimeout(() => setSaved(false), 1500); }}>
            {saved ? "Saved ✓" : `Save to “${active.name}”`}
          </button>
        )}
      >
        <textarea className="lyrics-input" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
        <p className="muted small">Use section tags like [Verse 1], [Hook], [Điệp khúc] or “Bridge:”. Counts are whitespace syllables; rhyme tails remove the initial consonant and tone mark.</p>
        <ErrorBox error={error} />
      </Card>
      <div className="stack">
        {result && (
          <>
            <Card title="Overview">
              <div className="stats">
                <Stat label="Sections" value={result.summary.sections} />
                <Stat label="Lines" value={result.summary.lines} />
                <Stat label="Syllables / line" value={result.summary.syllables_mean} />
                <Stat label="Min–max" value={`${result.summary.syllables_min}–${result.summary.syllables_max}`} />
              </div>
              {result.hints.length > 0 && <ul className="warnings">{result.hints.map((h) => <li key={h}>{h}</li>)}</ul>}
              {result.rhyme_groups.length > 0 && (
                <div className="tags wrap">
                  {result.rhyme_groups.map((g) => (
                    <span key={g.tail} className="tag" style={{ borderColor: tailColor.get(g.tail), color: tailColor.get(g.tail) }}>
                      -{g.tail} · lines {g.lines.join(", ")}
                    </span>
                  ))}
                </div>
              )}
            </Card>
            {result.sections.map((s, si) => (
              <Card key={si} title={`${s.name} · ${s.line_count} lines · avg ${s.syllables_mean}`} actions={<span className="muted small">rhyme density {Math.round(s.rhyme_density * 100)}%</span>}>
                <table className="lyric-table">
                  <thead>
                    <tr><th>#</th><th>Line</th><th>Syl</th><th>Tail</th><th>Tone</th></tr>
                  </thead>
                  <tbody>
                    {s.lines.map((l) => (
                      <tr key={l.index} className={l.flag ? "flag" : ""}>
                        <td className="muted">{l.index + 1}</td>
                        <td>{l.text}</td>
                        <td>
                          <span className="syl-bar" style={{ width: `${Math.min(100, l.syllables * 6)}px` }} />
                          {l.syllables}
                        </td>
                        <td style={{ color: tailColor.get(l.rhyme_tail) ?? "inherit" }}>{l.rhyme_tail || "—"}</td>
                        <td className="muted small">{l.tone ? `${l.tone} (${l.tone_class})` : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
