/**
 * Đếm âm tiết để căn lời theo nhịp.
 * Tiếng Việt: mỗi tiếng (cách nhau bằng khoảng trắng) là một âm tiết.
 * Tiếng Anh/Hàn phiên âm: ước lượng theo cụm nguyên âm.
 */
const VI_MARKS = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

export function countWordSyllables(word: string): number {
  const w = word.toLowerCase().replace(/[^\p{L}']/gu, "");
  if (!w) return 0;
  if (VI_MARKS.test(w)) return 1;
  const groups = w.match(/[aeiouy]+/g)?.length ?? 0;
  const silentE = w.length > 2 && w.endsWith("e") && !/[aeiouy]e$/.test(w) && !w.endsWith("le") ? 1 : 0;
  return Math.max(1, groups - silentE);
}

export function countSyllables(line: string): number {
  return line.split(/\s+/).reduce((sum, word) => sum + countWordSyllables(word), 0);
}

export type LineKind = "section" | "empty" | "lyric";

export interface LineInfo {
  text: string;
  kind: LineKind;
  syllables: number;
  fit: "short" | "ok" | "long" | null;
}

/** Mỗi dòng lời = 1 ô nhịp; so số âm tiết với khoảng gợi ý của dòng nhạc. */
export function analyzeLyrics(text: string, [min, max]: [number, number]): LineInfo[] {
  return text.split("\n").map((raw) => {
    const line = raw.trim();
    if (!line) return { text: raw, kind: "empty", syllables: 0, fit: null };
    if (/^\[.*\]$/.test(line)) return { text: raw, kind: "section", syllables: 0, fit: null };
    const syllables = countSyllables(line);
    const fit = syllables < min ? "short" : syllables > max ? "long" : "ok";
    return { text: raw, kind: "lyric", syllables, fit };
  });
}

/** Thời lượng bài (giây) nếu mỗi dòng lời là một ô nhịp 4 phách. */
export function songSeconds(lines: LineInfo[], bpm: number): number {
  const bars = lines.filter((l) => l.kind === "lyric").length;
  return (bars * 4 * 60) / bpm;
}
