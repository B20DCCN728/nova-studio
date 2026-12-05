import { describe, expect, it } from "vitest";

import { GENRES } from "../../genre/genres";
import { analyzeLyrics, countSyllables, countWordSyllables, songSeconds } from "./lyrics";
import { PRESETS, STEPS, TRACKS, stepSeconds, swungStep } from "./presets";

describe("presets", () => {
  it("mỗi dòng nhạc có đủ 4 nhạc cụ × 16 bước, BPM hợp lý", () => {
    for (const genre of GENRES) {
      const preset = PRESETS[genre];
      expect(preset.bpm).toBeGreaterThanOrEqual(60);
      expect(preset.bpm).toBeLessThanOrEqual(180);
      for (const track of TRACKS) expect(preset.pattern[track]).toHaveLength(STEPS);
      expect(preset.pattern.kick.some(Boolean)).toBe(true);
    }
  });

  it("swing giữ nguyên tổng thời lượng mỗi cặp bước", () => {
    expect(stepSeconds(120)).toBeCloseTo(0.125);
    const pair = swungStep(120, 0.2, 0) + swungStep(120, 0.2, 1);
    expect(pair).toBeCloseTo(2 * stepSeconds(120));
    expect(swungStep(120, 0.2, 0)).toBeGreaterThan(swungStep(120, 0.2, 1));
  });
});

describe("lyrics", () => {
  it("tiếng Việt: mỗi tiếng một âm tiết", () => {
    expect(countSyllables("Đêm thành phố đèn đường vẫn sáng")).toBe(7);
    expect(countSyllables("  mưa   rơi  ")).toBe(2);
  });

  it("tiếng Anh: ước lượng theo cụm nguyên âm", () => {
    expect(countWordSyllables("money")).toBe(2);
    expect(countWordSyllables("make")).toBe(1);
    expect(countWordSyllables("beautiful")).toBe(3);
    expect(countWordSyllables("...")).toBe(0);
  });

  it("phân loại dòng và đánh giá độ vừa flow", () => {
    const lines = analyzeLyrics("[Hook]\nmột hai\n\nmột hai ba bốn năm sáu\n" + "la ".repeat(12), [4, 8]);
    expect(lines.map((l) => l.kind)).toEqual(["section", "lyric", "empty", "lyric", "lyric"]);
    expect(lines.map((l) => l.fit)).toEqual([null, "short", null, "ok", "long"]);
    expect(songSeconds(lines, 120)).toBe(6);
  });
});
