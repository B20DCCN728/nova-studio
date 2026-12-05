/** Sáu dòng nhạc khởi đầu; màu dùng cho visualizer và ô beat. Phong cách, không phải nghệ sĩ. */
export const GENRES = ["hiphop", "pop", "kpop", "phonk", "drill", "vpop"] as const;
export type Genre = (typeof GENRES)[number];
export const GENRE_INFO: Record<Genre, { label: string; color: string }> = {
  hiphop: { label: "Hip-hop / Trap", color: "#fbbf24" },
  pop: { label: "Pop", color: "#f9a8d4" },
  kpop: { label: "K-pop", color: "#c4b5fd" },
  phonk: { label: "Phonk", color: "#f87171" },
  drill: { label: "Drill", color: "#7dd3fc" },
  vpop: { label: "V-pop", color: "#6ee7b7" },
};

export const STEPS = 16;
export const TRACKS = ["kick", "snare", "hat", "bass"] as const;
export type Track = (typeof TRACKS)[number];
export type Pattern = Record<Track, boolean[]>;

export interface GenrePreset {
  bpm: number;
  /** 0 = thẳng, 0.6 = swing rất mạnh (áp cho bước lẻ). */
  swing: number;
  /** Nốt gốc của bass, tần số Hz (quãng 1). */
  root: { name: string; hz: number };
  /** Số âm tiết gợi ý mỗi ô nhịp (4 phách) để lời vừa flow. */
  syllablesPerBar: [number, number];
  pattern: Pattern;
}

/** "x..." → mảng 16 bước; x = có nốt. */
function steps(s: string): boolean[] {
  const clean = s.replace(/\s/g, "");
  if (clean.length !== STEPS) throw new Error(`Pattern phải đủ ${STEPS} bước: ${s}`);
  return [...clean].map((c) => c === "x");
}

function pattern(kick: string, snare: string, hat: string, bass: string): Pattern {
  return { kick: steps(kick), snare: steps(snare), hat: steps(hat), bass: steps(bass) };
}

// Mẫu nhịp gốc (tự soạn) đặc trưng phong cách, không sao chép bài cụ thể nào.
export const PRESETS: Record<Genre, GenrePreset> = {
  hiphop: {
    bpm: 140, swing: 0, root: { name: "F", hz: 43.65 }, syllablesPerBar: [8, 16],
    pattern: pattern("x... .... ..x. ....", ".... .... x... ....", "x.x. x.xx x.x. xxxx", "x... .... ..x. ...."),
  },
  pop: {
    bpm: 112, swing: 0, root: { name: "A", hz: 55 }, syllablesPerBar: [6, 10],
    pattern: pattern("x... x... x... x...", ".... x... .... x...", "..x. ..x. ..x. ..x.", "x..x ..x. x..x ..x."),
  },
  kpop: {
    bpm: 124, swing: 0, root: { name: "D", hz: 36.71 }, syllablesPerBar: [6, 12],
    pattern: pattern("x... ..x. x... ..x.", ".... x... .... x..x", "x.xx x.xx x.xx x.xx", "x.x. ..x. x.x. ..xx"),
  },
  phonk: {
    bpm: 132, swing: 0.15, root: { name: "C#", hz: 34.65 }, syllablesPerBar: [8, 14],
    pattern: pattern("x..x ..x. x..x ..x.", ".... x... .... x...", "xxxx xxxx xxxx xxxx", "x..x ..x. x..x ..x."),
  },
  drill: {
    bpm: 142, swing: 0.1, root: { name: "G", hz: 49 }, syllablesPerBar: [8, 16],
    pattern: pattern("x... .... ..x. .x..", ".... .... x... ..x.", "x..x x.x. x..x x.xx", "x... ..x. .... x..."),
  },
  vpop: {
    bpm: 92, swing: 0.2, root: { name: "E", hz: 41.2 }, syllablesPerBar: [5, 9],
    pattern: pattern("x... .... x.x. ....", ".... x... .... x...", "x.x. x.x. x.x. x.x.", "x... ..x. x... ...."),
  },
};

export function clonePattern(p: Pattern): Pattern {
  return { kick: [...p.kick], snare: [...p.snare], hat: [...p.hat], bass: [...p.bass] };
}

/** Thời lượng một bước 1/16 (giây). */
export function stepSeconds(bpm: number): number {
  return 60 / bpm / 4;
}

/** Bước lẻ bị đẩy muộn theo swing; trả độ dài bước hiện tại. */
export function swungStep(bpm: number, swing: number, step: number): number {
  const base = stepSeconds(bpm);
  return step % 2 === 0 ? base * (1 + swing) : base * (1 - swing);
}
