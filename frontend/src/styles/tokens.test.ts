import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { GENRES } from "../genre/genres";
import { THEMES } from "../theme/ThemeContext";

const css = readFileSync("src/styles/tokens.css", "utf-8").split(String.fromCharCode(13)).join("");

function tokens(theme: string): Record<string, string> {
  const block = (selector: string) => {
    const start = css.indexOf(selector);
    return css.slice(css.indexOf("{", start), css.indexOf("}", start));
  };
  const parse = (body: string) =>
    Object.fromEntries([...body.matchAll(/--nova-([\w-]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]));
  return { ...parse(block(':root,\n[data-theme="dark"]')), ...parse(block(`[data-theme="${theme}"]`)) };
}

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe.each(THEMES)("theme %s đạt WCAG AA", (theme) => {
  const t = tokens(theme);
  const text = ["text", "text-muted", "accent", "accent-2", "warning", "danger", "success"];
  const names = [...text, ...GENRES.map((genre) => `genre-${genre}`)];

  it.each(names)("%s trên mọi bề mặt ≥ 4.5:1", (name) => {
    expect(t[name], `thiếu token ${name}`).toBeDefined();
    for (const surface of ["bg", "surface-1", "surface-2"]) {
      expect(contrast(t[name], t[surface]), `${name}/${surface}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("chữ trên nền nhấn ≥ 4.5:1", () => {
    expect(contrast(t["on-accent"], t.accent)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("tương phản cao", () => {
  it("tắt quầng sáng", () => {
    const start = css.indexOf('[data-theme="high-contrast"]');
    const block = css.slice(start, css.indexOf("}", start));
    expect(block).toMatch(/--nova-glow-strength:\s*0;/);
  });
});
