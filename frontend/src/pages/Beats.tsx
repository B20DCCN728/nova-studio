import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Card, Field } from "../components/ui";
import { BeatEngine } from "../features/beats/audio";
import { BeatGrid } from "../features/beats/BeatGrid";
import { BeatVisualizer } from "../features/beats/BeatVisualizer";
import { LyricsPad } from "../features/beats/LyricsPad";
import { GENRES, GENRE_INFO, PRESETS, STEPS, clonePattern, type Genre, type Pattern, type Track } from "../features/beats/presets";
import { ChatPanel } from "../features/llm/ChatPanel";
import { useProjects, useUpdateProject } from "../lib/data";
import { getAudio } from "../store/player";
import { useUi } from "../store/ui";
import { Page, PageHeader } from "./Page";

const SAMPLE_LYRICS = `[Verse]
Đêm thành phố đèn đường vẫn sáng
Bước chân này chưa từng biết nản
Mang giấc mơ đi qua từng ngã
Gió ngược chiều mình vẫn cứ ca

[Hook]
Bay lên cao như ánh sao trời
Nova sáng rực khắp muôn nơi`;

const emptyPattern = (): Pattern => ({
  kick: Array(STEPS).fill(false),
  snare: Array(STEPS).fill(false),
  hat: Array(STEPS).fill(false),
  bass: Array(STEPS).fill(false),
});

function isGenre(value: unknown): value is Genre {
  return typeof value === "string" && (GENRES as readonly string[]).includes(value);
}

/** Beat Studio: máy beat 16 bước (Web Audio), visualizer, viết lời theo ô nhịp, trợ lý AI có ngữ cảnh. */
export function BeatsPage() {
  const { data: projects } = useProjects();
  const activeId = useUi((s) => s.activeProjectId);
  const active = projects?.find((p) => p.id === activeId) ?? null;
  const update = useUpdateProject();

  const [genre, setGenre] = useState<Genre>("hiphop");
  const preset = PRESETS[genre];
  const [pattern, setPattern] = useState<Pattern>(() => clonePattern(preset.pattern));
  const [bpm, setBpm] = useState(preset.bpm);
  const [volume, setVolume] = useState(0.8);
  const [playing, setPlaying] = useState(false);
  const [step, setStep] = useState(-1);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [lyrics, setLyrics] = useState(SAMPLE_LYRICS);
  const [tab, setTab] = useState<"lyrics" | "ai">("lyrics");
  const [saved, setSaved] = useState<string | null>(null);
  const engine = useRef<BeatEngine | null>(null);
  const loadedProject = useRef<number | null>(null);
  const color = GENRE_INFO[genre].color;

  // Nạp lời/BPM/dòng nhạc của dự án đang chọn (một lần mỗi dự án).
  useEffect(() => {
    if (!active || loadedProject.current === active.id) return;
    loadedProject.current = active.id;
    if (active.lyrics) setLyrics(active.lyrics);
    if (isGenre(active.genre)) {
      setGenre(active.genre);
      setPattern(clonePattern(PRESETS[active.genre].pattern));
    }
    if (active.bpm) setBpm(Math.round(active.bpm));
  }, [active]);

  useEffect(() => {
    const e = engine.current;
    if (!e) return;
    e.pattern = pattern;
    e.bpm = bpm;
    e.swing = preset.swing;
    e.rootHz = preset.root.hz;
    e.setVolume(volume);
  }, [pattern, bpm, volume, preset]);

  useEffect(() => () => void engine.current?.dispose(), []);

  const togglePlay = useCallback(async () => {
    engine.current ??= new BeatEngine(pattern);
    const e = engine.current;
    if (e.playing) {
      e.stop();
      setPlaying(false);
      return;
    }
    getAudio().pause(); // tránh chồng tiếng với track đang phát
    Object.assign(e, { pattern, bpm, swing: preset.swing, rootHz: preset.root.hz });
    e.setVolume(volume);
    e.onStep = setStep;
    await e.start();
    setAnalyser(e.analyser);
    setPlaying(true);
  }, [pattern, bpm, preset, volume]);

  function chooseGenre(next: Genre) {
    setGenre(next);
    setPattern(clonePattern(PRESETS[next].pattern));
    setBpm(PRESETS[next].bpm);
  }

  function toggleStep(track: Track, index: number) {
    const turningOn = !pattern[track][index];
    setPattern((prev) => {
      const next = clonePattern(prev);
      next[track][index] = !next[track][index];
      return next;
    });
    if (turningOn) engine.current?.preview(track);
  }

  async function saveToProject() {
    if (!active) return;
    await update.mutateAsync({ id: active.id, patch: { lyrics, bpm, genre } });
    setSaved(`Đã lưu vào “${active.name}”`);
    setTimeout(() => setSaved(null), 2500);
  }

  const systemPrompt = useMemo(
    () =>
      `Bạn là trợ lý sáng tác trong Nova Studio. Bài đang viết: dòng nhạc ${GENRE_INFO[genre].label}, ${bpm} BPM, ` +
      `tông ${preset.root.name} thứ, mỗi dòng lời là một ô nhịp, gợi ý ${preset.syllablesPerBar[0]}–` +
      `${preset.syllablesPerBar[1]} âm tiết mỗi dòng. Không bắt chước giọng hay tên nghệ sĩ thật. ` +
      `Lời hiện tại:\n${lyrics}`,
    [genre, bpm, preset, lyrics],
  );

  const bar = step < 0 ? 0 : Math.floor(step / 4) + 1;
  const beat = step < 0 ? 0 : (step % 4) + 1;

  return (
    <Page>
      <div className="page-pad">
        <PageHeader
          title="Beat Studio"
          subtitle={active ? `Dự án: ${active.name}` : "Chọn một dự án ở thanh bên để lưu lời và beat."}
          actions={
            <>
              {saved && <span className="chip on">{saved}</span>}
              <button className="primary" disabled={!active || update.isPending} onClick={() => void saveToProject()}>
                Lưu vào dự án
              </button>
            </>
          }
        />
        <div className="genre-strip" role="group" aria-label="Dòng nhạc">
          {GENRES.map((g) => (
            <button
              key={g}
              type="button"
              aria-pressed={g === genre}
              className={`chip toggle ${g === genre ? "on" : ""}`}
              style={{ ["--genre" as string]: GENRE_INFO[g].color }}
              onClick={() => chooseGenre(g)}
            >
              <span className="genre-dot" /> {GENRE_INFO[g].label} <span className="mono muted">{PRESETS[g].bpm}</span>
            </button>
          ))}
        </div>

        <div className="beats-layout">
          <div className="stack">
            <Card className="transport">
              <div className="row transport-row">
                <button
                  type="button"
                  className={`transport-play ${playing ? "on" : ""}`}
                  style={{ ["--genre" as string]: color }}
                  aria-label={playing ? "Dừng" : "Phát"}
                  onClick={() => void togglePlay()}
                >
                  {playing ? "■" : "▶"}
                </button>
                <div className="transport-pos">
                  <span className="mono">{String(bar).padStart(2, "0")}.{beat}</span>
                  <span className="muted small">ô nhịp . phách</span>
                </div>
                <Field label={`BPM · ${bpm}`}>
                  <input type="range" min={60} max={180} value={bpm} aria-label="BPM" onChange={(e) => setBpm(Number(e.target.value))} />
                </Field>
                <Field label="Âm lượng">
                  <input type="range" min={0} max={1} step={0.01} value={volume} onChange={(e) => setVolume(Number(e.target.value))} />
                </Field>
                <div className="row">
                  <button onClick={() => setPattern(clonePattern(preset.pattern))}>Mẫu gốc</button>
                  <button onClick={() => setPattern(emptyPattern())}>Xoá hết</button>
                </div>
              </div>
              <p className="muted small">
                Tông {preset.root.name}m · swing {Math.round(preset.swing * 100)}% · flow {preset.syllablesPerBar[0]}–
                {preset.syllablesPerBar[1]} âm tiết/ô nhịp
              </p>
            </Card>
            <Card className="viz-card">
              <BeatVisualizer analyser={playing ? analyser : null} color={color} label="Phổ âm thanh phát sáng theo beat" />
              {!playing && <p className="muted small viz-hint">Nhấn ▶ để nghe beat. Bấm ô để bật/tắt nốt.</p>}
            </Card>
            <Card title="Beat 16 bước">
              <BeatGrid pattern={pattern} current={step} color={color} onToggle={toggleStep} />
            </Card>
          </div>

          <Card className="beats-side">
            <div className="segmented" role="tablist" aria-label="Không gian làm việc">
              {(["lyrics", "ai"] as const).map((name) => (
                <button key={name} role="tab" aria-selected={tab === name} className={tab === name ? "on" : ""} onClick={() => setTab(name)}>
                  {tab === name && <span className="seg-bg" />}
                  <span>{name === "lyrics" ? "Lời" : "Trợ lý AI"}</span>
                </button>
              ))}
            </div>
            {tab === "lyrics" ? (
              <LyricsPad value={lyrics} onChange={setLyrics} syllablesPerBar={preset.syllablesPerBar} bpm={bpm} />
            ) : (
              <ChatPanel systemPrompt={systemPrompt} compact />
            )}
          </Card>
        </div>
      </div>
    </Page>
  );
}
