// Procedural cover art: deterministic SVG (gradient mesh, shapes, film grain) from a seed.
// It gives every project and track a unique, rights-free visual until the user uploads
// their own artwork or artist photos.
import { themeById, type ThemeId } from "./themes";

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed: number) {
  let s = seed || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

export interface Artwork {
  url: string;
  colors: string[];
  accent: string;
}

const cache = new Map<string, Artwork>();

export function artwork(seed: string, theme: ThemeId, variant: "cover" | "hero" = "cover"): Artwork {
  const key = `${seed}|${theme}|${variant}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const t = themeById(theme);
  const r = rng(hash(key));
  const pick = () => t.art[1 + Math.floor(r() * (t.art.length - 1))];
  const w = variant === "hero" ? 1600 : 600;
  const h = variant === "hero" ? 900 : 600;
  const blobs = Array.from({ length: 5 }, (_, i) => {
    const cx = Math.round(r() * w);
    const cy = Math.round(r() * h);
    const rad = Math.round((0.35 + r() * 0.45) * Math.max(w, h));
    return `<radialGradient id="g${i}" cx="${cx}" cy="${cy}" r="${rad}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${pick()}" stop-opacity="${(0.55 + r() * 0.4).toFixed(2)}"/><stop offset="1" stop-color="${t.art[0]}" stop-opacity="0"/></radialGradient>`;
  });
  const layers = blobs.map((_, i) => `<rect width="${w}" height="${h}" fill="url(#g${i})"/>`).join("");
  const style = Math.floor(r() * 3);
  let shape = "";
  if (style === 0) {
    // sunset disc with horizontal cuts
    const cx = w * (0.3 + r() * 0.4);
    const cy = h * (0.35 + r() * 0.25);
    const rad = Math.min(w, h) * (0.22 + r() * 0.12);
    const cuts = Array.from({ length: 6 }, (_, i) => `<rect x="0" y="${cy + rad * (0.1 + i * 0.16)}" width="${w}" height="${3 + i * 2}" fill="${t.art[0]}"/>`).join("");
    shape = `<circle cx="${cx}" cy="${cy}" r="${rad}" fill="${t.accent}" opacity="0.9"/>${cuts}`;
  } else if (style === 1) {
    // concentric rings like a vinyl
    const cx = w * (0.25 + r() * 0.5);
    const cy = h * (0.3 + r() * 0.4);
    shape = Array.from({ length: 9 }, (_, i) => `<circle cx="${cx}" cy="${cy}" r="${30 + i * Math.min(w, h) * 0.05}" fill="none" stroke="${i % 3 === 0 ? t.accent : pick()}" stroke-opacity="${(0.25 + r() * 0.5).toFixed(2)}" stroke-width="${1 + r() * 3}"/>`).join("");
  } else {
    // equaliser bars
    const n = 28;
    const bw = w / n;
    shape = Array.from({ length: n }, (_, i) => {
      const bh = h * (0.1 + r() * 0.5) * (0.6 + 0.4 * Math.sin((i / n) * Math.PI));
      return `<rect x="${i * bw + bw * 0.2}" y="${h - bh}" width="${bw * 0.6}" height="${bh}" rx="${bw * 0.3}" fill="${i % 5 === 0 ? t.accent : pick()}" opacity="0.75"/>`;
    }).join("");
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice"><defs>${blobs.join("")}<filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0.09 0"/></filter></defs><rect width="${w}" height="${h}" fill="${t.art[0]}"/>${layers}${shape}<rect width="${w}" height="${h}" filter="url(#n)"/></svg>`;
  const art: Artwork = { url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, colors: t.art, accent: t.accent };
  cache.set(key, art);
  return art;
}
