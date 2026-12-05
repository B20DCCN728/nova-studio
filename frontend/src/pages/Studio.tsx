import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { Button } from "../components/Button";
import { GenreChip } from "../components/GenreChip";
import { Panel } from "../components/Panel";
import { Assistant } from "../features/assistant/Assistant";
import { BeatEngine } from "../features/studio/audio";
import { LyricsPad } from "../features/studio/LyricsPad";
import { PRESETS, clonePattern, type Pattern, type Track } from "../features/studio/presets";
import { Sequencer } from "../features/studio/Sequencer";
import { Visualizer } from "../features/studio/Visualizer";
import { GENRES, type Genre } from "../genre/genres";
import { cn } from "../lib/cn";

const SAMPLE_LYRICS = `[Verse]
Đêm thành phố đèn đường vẫn sáng
Bước chân này chưa từng biết nản
Mang giấc mơ đi qua từng ngã
Gió ngược chiều mình vẫn cứ ca

[Hook]
Bay lên cao như ánh sao trời
Nova sáng rực khắp muôn nơi`;

const ROADMAP = ["generate", "stems", "vocal", "mcp"] as const;

export function Studio() {
  const { t } = useTranslation();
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
  const engine = useRef<BeatEngine | null>(null);
  const colorVar = `--nova-genre-${genre}`;

  const getEngine = useCallback(() => {
    engine.current ??= new BeatEngine(pattern);
    return engine.current;
  }, [pattern]);

  // Đồng bộ thông số sang engine (đang phát cũng đổi ngay).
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
    const e = getEngine();
    if (e.playing) {
      e.stop();
      setPlaying(false);
      return;
    }
    Object.assign(e, { pattern, bpm, swing: preset.swing, rootHz: preset.root.hz });
    e.setVolume(volume);
    e.onStep = setStep;
    await e.start();
    setAnalyser(e.analyser);
    setPlaying(true);
  }, [getEngine, pattern, bpm, preset, volume]);

  // Phím cách = phát/dừng (trừ khi đang gõ chữ).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.code !== "Space" || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(target.tagName)) return;
      event.preventDefault();
      void togglePlay();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [togglePlay]);

  function chooseGenre(next: Genre) {
    setGenre(next);
    setPattern(clonePattern(PRESETS[next].pattern));
    setBpm(PRESETS[next].bpm);
  }

  function toggleStep(track: Track, index: number) {
    setPattern((prev) => {
      const next = clonePattern(prev);
      next[track][index] = !next[track][index];
      return next;
    });
    if (!pattern[track][index]) engine.current?.preview(track);
  }

  const systemPrompt = useMemo(
    () =>
      `Bạn là trợ lý sáng tác trong Nova Studio. Bài đang viết: dòng nhạc ${t(`genre.${genre}`)}, ` +
      `${bpm} BPM, tông ${preset.root.name} thứ, mỗi dòng lời là một ô nhịp, ` +
      `gợi ý ${preset.syllablesPerBar[0]}–${preset.syllablesPerBar[1]} âm tiết mỗi dòng. ` +
      `Không bắt chước giọng hay tên nghệ sĩ thật. Lời hiện tại:\n${lyrics}`,
    [t, genre, bpm, preset, lyrics],
  );

  const bar = step < 0 ? 0 : Math.floor(step / 4) + 1;
  const beat = step < 0 ? 0 : (step % 4) + 1;

  return (
    <div
      className="grid min-h-full gap-3 p-3 lg:grid-cols-[230px_minmax(0,1fr)_420px]"
      style={{ ["--nova-beat" as string]: `${60 / bpm}s` }}
    >
      {/* Cột trái: dòng nhạc */}
      <div className="flex flex-col gap-3">
        <Panel title={t("studio.genres")} glass>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {GENRES.map((g) => (
              <li key={g}>
                <button
                  type="button"
                  aria-pressed={g === genre}
                  onClick={() => chooseGenre(g)}
                  className={cn(
                    "flex w-full cursor-pointer items-center justify-between gap-2 border border-transparent bg-transparent px-1 py-1 text-left",
                    g === genre ? "border-line bg-surface-2" : "hover:bg-surface-2",
                  )}
                >
                  <GenreChip genre={g} active={g === genre} />
                  <span className="nova-data text-[11px] text-muted">{PRESETS[g].bpm}</span>
                </button>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title={t("studio.preset")} glass>
          <dl className="nova-data m-0 grid grid-cols-2 gap-x-2 gap-y-1 text-xs">
            <dt className="text-muted">{t("studio.key")}</dt>
            <dd className="m-0">{preset.root.name}m</dd>
            <dt className="text-muted">{t("studio.swing")}</dt>
            <dd className="m-0">{Math.round(preset.swing * 100)}%</dd>
            <dt className="text-muted">{t("studio.flow")}</dt>
            <dd className="m-0">
              {preset.syllablesPerBar[0]}–{preset.syllablesPerBar[1]}
            </dd>
          </dl>
        </Panel>
        <Panel title={t("studio.roadmap")} glass>
          <ul className="m-0 flex list-none flex-col gap-1 p-0 text-xs text-muted">
            {ROADMAP.map((item) => (
              <li key={item}>◇ {t(`studio.soonItems.${item}`)}</li>
            ))}
          </ul>
        </Panel>
      </div>

      {/* Cột giữa: transport, visualizer, sequencer */}
      <div className="flex min-w-0 flex-col gap-3">
        <Panel glass glow>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => void togglePlay()}
              aria-label={playing ? t("studio.stop") : t("studio.play")}
              className={cn(
                "grid size-14 cursor-pointer place-items-center rounded-full border-2 bg-surface-2 text-2xl",
                playing ? "nova-pulse border-accent text-accent" : "border-line text-fg hover:border-accent",
              )}
              style={{ color: `var(${colorVar})` }}
            >
              <span aria-hidden="true">{playing ? "■" : "▶"}</span>
            </button>
            <div className="nova-data flex flex-col">
              <span className="nova-glow-text text-3xl leading-none">
                {String(bar).padStart(2, "0")}.{beat}
              </span>
              <span className="text-[11px] text-muted">{t("studio.position")}</span>
            </div>
            <label className="flex flex-col gap-1 text-xs text-muted">
              {t("studio.bpm")}
              <span className="flex items-center gap-2">
                <input
                  type="range"
                  min={60}
                  max={180}
                  value={bpm}
                  onChange={(e) => setBpm(Number(e.target.value))}
                  className="w-32 accent-[var(--nova-accent)]"
                  aria-label={t("studio.bpm")}
                />
                <output className="nova-data w-8 text-sm text-fg">{bpm}</output>
              </span>
            </label>
            <label className="flex flex-col gap-1 text-xs text-muted">
              {t("studio.volume")}
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                className="w-28 accent-[var(--nova-accent-2)]"
              />
            </label>
            <div className="ml-auto flex gap-2">
              <Button onClick={() => setPattern(clonePattern(preset.pattern))}>{t("studio.reset")}</Button>
              <Button
                onClick={() =>
                  setPattern({ kick: Array(16).fill(false), snare: Array(16).fill(false), hat: Array(16).fill(false), bass: Array(16).fill(false) })
                }
              >
                {t("studio.clear")}
              </Button>
            </div>
          </div>
        </Panel>

        <Panel glass className="nova-beam min-h-64 flex-1">
          <Visualizer analyser={playing ? analyser : null} colorVar={colorVar} label={t("studio.visualizer")} />
          {!playing && (
            <p className="m-0 -mt-8 text-center text-xs text-muted">{t("studio.pressPlay")}</p>
          )}
        </Panel>

        <Panel title={t("studio.sequencer")} glass>
          <Sequencer pattern={pattern} current={step} colorVar={colorVar} onToggle={toggleStep} />
        </Panel>
      </div>

      {/* Cột phải: lời + trợ lý AI */}
      <div className="flex min-h-0 flex-col gap-3">
        <div role="tablist" aria-label={t("studio.workspace")} className="flex gap-1">
          {(["lyrics", "ai"] as const).map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={tab === name}
              onClick={() => setTab(name)}
              className={cn(
                "cursor-pointer border-b-2 bg-transparent px-3 py-1.5 text-sm font-semibold",
                tab === name ? "border-accent text-fg" : "border-transparent text-muted hover:text-fg",
              )}
            >
              {t(`studio.tabs.${name}`)}
            </button>
          ))}
        </div>
        <div role="tabpanel" className="flex min-h-0 flex-1 flex-col">
          {tab === "lyrics" ? (
            <Panel glass className="flex flex-1 flex-col">
              <LyricsPad value={lyrics} onChange={setLyrics} syllablesPerBar={preset.syllablesPerBar} bpm={bpm} />
            </Panel>
          ) : (
            <Assistant systemPrompt={systemPrompt} />
          )}
        </div>
      </div>
    </div>
  );
}
