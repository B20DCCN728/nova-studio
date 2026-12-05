// Four mood themes inspired by aesthetics (not by any real artist). Each sets CSS variables
// on <html data-theme="..."> (see styles.css) and drives the generated artwork palette.

export type ThemeId = "saigon-night" | "neon-noir" | "street-grain" | "pastel-pop";

export interface ThemeDef {
  id: ThemeId;
  name: string;
  tagline: string;
  /** Colours used by the procedural artwork generator, dark to light. */
  art: string[];
  accent: string;
  dark: boolean;
}

export const THEMES: ThemeDef[] = [
  { id: "saigon-night", name: "Saigon Night", tagline: "Neon tím hồng trên phố mưa", art: ["#0b0620", "#2b1055", "#784ba0", "#ff3cac", "#2b86c5"], accent: "#ff3cac", dark: true },
  { id: "neon-noir", name: "Neon Noir", tagline: "Đỏ neon, đêm đen, synth thập niên 80", art: ["#050507", "#2a0710", "#7c0a1e", "#ff1744", "#ff8a65"], accent: "#ff2d55", dark: true },
  { id: "street-grain", name: "Street Grain", tagline: "Đen trắng, grain phim, streetwear", art: ["#0a0a0a", "#262626", "#5c5c5c", "#d9d9d9", "#ff6a00"], accent: "#ff6a00", dark: true },
  { id: "pastel-pop", name: "Pastel Pop", tagline: "Gradient ấm, mềm, sáng", art: ["#1b1530", "#ffb3c7", "#b8a6ff", "#ffe0a3", "#9be7ff"], accent: "#ff7eb6", dark: true },
];

export const themeById = (id: string): ThemeDef => THEMES.find((t) => t.id === id) ?? THEMES[0];
