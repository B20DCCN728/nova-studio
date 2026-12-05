/** Sáu dòng nhạc đầu tiên (GOAL_PLAN 2.2). Hồ sơ chi tiết (BPM, cấu trúc, flow) ở backend. */
export const GENRES = ["hiphop", "pop", "kpop", "phonk", "drill", "vpop"] as const;
export type Genre = (typeof GENRES)[number];
