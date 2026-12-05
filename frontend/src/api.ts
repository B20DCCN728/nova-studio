// Typed client for the Music AI Studio REST API. All calls are relative so the Vite dev
// proxy (and nginx in Docker) can forward them to FastAPI without CORS issues.

export const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? "/api/v1";

export type ScaleName =
  | "major" | "minor" | "harmonic_minor" | "melodic_minor"
  | "dorian" | "phrygian" | "lydian" | "mixolydian" | "locrian";
export const SCALES: ScaleName[] = [
  "major", "minor", "harmonic_minor", "melodic_minor", "dorian", "phrygian", "lydian", "mixolydian", "locrian",
];
export const KEYS = ["C", "C#", "Db", "D", "D#", "Eb", "E", "F", "F#", "Gb", "G", "G#", "Ab", "A", "A#", "Bb", "B"];
export type Quality = "triad" | "seventh" | "extended";
export const STATUSES = ["idea", "writing", "recording", "mixing", "mastering", "released", "archived"] as const;
export type Status = (typeof STATUSES)[number];

export interface Project {
  id: number;
  name: string;
  artist: string | null;
  genre: string | null;
  status: Status;
  bpm: number | null;
  key: string | null;
  scale: ScaleName | null;
  lyrics: string | null;
  notes: string | null;
  data: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}
export type ProjectInput = Partial<Omit<Project, "id" | "created_at" | "updated_at">> & { name?: string };

export interface Chord {
  degree: number;
  roman: string;
  symbol: string;
  root: string;
  intervals: number[];
  notes: number[];
  note_names: string[];
}
export interface ProgressionRequest {
  key: string;
  scale: ScaleName;
  degrees: number[];
  quality: Quality;
  bpm: number;
  bars_per_chord: number;
  include_bass?: boolean;
}
export interface ProgressionResponse {
  key: string;
  scale: ScaleName;
  scale_notes: string[];
  quality: Quality;
  bpm: number;
  bars_per_chord: number;
  duration_seconds: number;
  chords: Chord[];
}

export interface MotifNote {
  pitch: number;
  name: string;
  start_beat: number;
  duration_beats: number;
  velocity: number;
}
export interface MotifRequest {
  key: string;
  scale: ScaleName;
  degrees: number[];
  bars_per_chord: number;
  density: "sparse" | "medium" | "busy";
  low: number;
  high: number;
  seed: number | null;
  bpm: number;
  format?: "json" | "midi";
}
export interface MotifResponse {
  key: string;
  scale: ScaleName;
  seed: number | null;
  density: string;
  total_beats: number;
  bpm: number;
  chords: Chord[];
  notes: MotifNote[];
}

export interface KeyEstimate {
  key: string | null;
  mode: string | null;
  label: string;
  confidence: number;
  correlation?: number;
  candidates: { label: string; correlation: number }[];
}
export interface AudioAnalysis {
  sample_rate: number;
  duration_seconds: number;
  levels: { peak_dbfs: number; rms_dbfs: number; crest_factor_db: number; clipping_ratio: number };
  waveform: { points: number; min: number[]; max: number[] };
  tempo_bpm: number | null;
  tempo_alternatives?: number[];
  beat_count: number;
  beat_times?: number[];
  key: KeyEstimate;
  rms: { mean: number; max: number; curve: number[] };
  chroma_mean: number[];
  chroma_labels?: string[];
  mfcc_mean: number[];
  mfcc_std?: number[];
  spectral_centroid_hz: number | null;
  warnings: string[];
}
export interface AudioAnalyzeResponse {
  file_id: string | null;
  filename: string;
  size_bytes: number;
  analysis: AudioAnalysis;
}

export interface PitchFrame {
  t: number;
  hz: number | null;
  midi: number | null;
  note: string | null;
  voiced: boolean;
}
export interface PitchResult {
  voiced_ratio: number;
  median_note: string | null;
  median_hz?: number;
  range: { low_note: string; high_note: string; semitones: number } | null;
  mean_abs_cents_off: number | null;
  note_histogram?: { note: string; frames: number }[];
  frames: PitchFrame[];
  warnings: string[];
  duration_seconds: number;
}

export interface LyricLine {
  index: number;
  text: string;
  syllables: number;
  ending: string;
  rhyme_tail: string;
  tone: string | null;
  tone_class: "bằng" | "trắc" | null;
  deviation: number;
  flag: boolean;
}
export interface LyricSection {
  name: string;
  line_count: number;
  syllables_total: number;
  syllables_mean: number;
  syllables_min: number;
  syllables_max: number;
  rhyme_density: number;
  lines: LyricLine[];
}
export interface LyricsAnalysis {
  summary: {
    sections: number; lines: number; syllables_total: number; syllables_mean: number;
    syllables_min: number; syllables_max: number; unique_endings: number;
  };
  sections: LyricSection[];
  repeated_endings: { word: string; lines: number[] }[];
  rhyme_groups: { tail: string; lines: number[] }[];
  hints: string[];
  method: string;
}

export interface AgentInfo {
  id: string;
  name: string;
  role: string;
  description: string;
  temperature: number;
  example: string;
}
export interface ProviderStatus {
  enabled: boolean;
  base_url: string;
  model: string | null;
}
export interface AgentRunResponse {
  agent: AgentInfo;
  model: string;
  content: string;
  usage?: Record<string, number> | null;
}
export interface Health {
  status: string;
  version: string;
  env: string;
  agents: ProviderStatus;
  ffmpeg?: boolean;
}

export type TrackKind = "demo" | "bounce" | "reference" | "stem" | "vocal";
export interface Track {
  id: string;
  project_id: number | null;
  title: string;
  artist: string | null;
  kind: TrackKind;
  original_filename: string;
  size_bytes: number;
  duration_seconds: number | null;
  status: "processing" | "ready" | "error";
  error: string | null;
  formats: { opus?: boolean; aac?: boolean } | null;
  hls_status: "none" | "processing" | "ready" | "error";
  analysis: (Omit<AudioAnalysis, "waveform"> & { waveform?: undefined }) | null;
  cover_image_id: string | null;
  created_at: string;
  updated_at: string;
}

export type ImageKind = "cover" | "artist" | "background";
export const LICENSES = [
  { id: "own-work", label: "My own work" },
  { id: "commissioned", label: "Commissioned (I have the rights)" },
  { id: "cc0", label: "CC0 / public domain" },
  { id: "cc-by", label: "CC BY" },
  { id: "cc-by-sa", label: "CC BY-SA" },
  { id: "unsplash", label: "Unsplash License" },
  { id: "pexels", label: "Pexels License" },
  { id: "purchased-stock", label: "Purchased stock" },
  { id: "ai-generated", label: "AI-generated (no real person)" },
  { id: "other", label: "Other (see source)" },
] as const;
export type LicenseId = (typeof LICENSES)[number]["id"];
export interface Palette {
  dominant: string;
  accent: string;
  is_dark: boolean;
  swatches: string[];
}
export interface ImageAsset {
  id: string;
  project_id: number | null;
  kind: ImageKind;
  original_filename: string;
  width: number;
  height: number;
  palette: Palette | null;
  credit: string;
  license: LicenseId;
  source_url: string | null;
  created_at: string;
}
export interface Peaks {
  points: number;
  min: number[];
  max: number[];
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function describeDetail(detail: unknown): string {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) {
    return detail
      .map((d) => (typeof d === "object" && d && "msg" in d ? `${(d as { loc?: unknown[] }).loc?.slice(1).join(".") ?? ""}: ${(d as { msg: string }).msg}` : String(d)))
      .join("; ");
  }
  return JSON.stringify(detail);
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, init);
  } catch {
    throw new ApiError(0, "Cannot reach the API. Is uvicorn running on port 8000?");
  }
  if (!res.ok) {
    let msg = `${res.status} ${res.statusText}`;
    try {
      const body = await res.json();
      if (body?.detail) msg = describeDetail(body.detail);
    } catch {
      /* not JSON */
    }
    throw new ApiError(res.status, msg);
  }
  if (res.status === 204) return undefined as T;
  const type = res.headers.get("content-type") ?? "";
  if (type.includes("application/json")) return (await res.json()) as T;
  return (await res.blob()) as T;
}

const json = (body: unknown, method = "POST"): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

function upload(path: string, file: File, params: Record<string, string | number> = {}) {
  const form = new FormData();
  form.append("file", file);
  const qs = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString();
  return { url: qs ? `${path}?${qs}` : path, init: { method: "POST", body: form } as RequestInit };
}

function form(fields: Record<string, string | number | boolean | null | undefined | Blob>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) {
    if (v === null || v === undefined || v === "") continue;
    f.append(k, v instanceof Blob ? v : String(v));
  }
  return f;
}

export const api = {
  health: () => request<Health>("/health"),
  listProjects: () => request<Project[]>("/projects"),
  createProject: (p: ProjectInput) => request<Project>("/projects", json(p)),
  updateProject: (id: number, p: ProjectInput) => request<Project>(`/projects/${id}`, json(p, "PATCH")),
  deleteProject: (id: number) => request<void>(`/projects/${id}`, { method: "DELETE" }),
  progression: (r: ProgressionRequest) => request<ProgressionResponse>("/music/progression", json(r)),
  progressionMidi: (r: ProgressionRequest) => request<Blob>("/music/midi", json(r)),
  motif: (r: MotifRequest) => request<MotifResponse>("/music/motif", json({ ...r, format: "json" })),
  motifMidi: (r: MotifRequest) => request<Blob>("/music/motif", json({ ...r, format: "midi" })),
  analyzeAudio: (file: File, waveformPoints = 800) => {
    const u = upload("/audio/analyze", file, { waveform_points: waveformPoints });
    return request<AudioAnalyzeResponse>(u.url, u.init);
  },
  audioUrl: (fileId: string) => `${API_BASE}/audio/${fileId}`,
  trackPitch: (file: File, fmin = "C2", fmax = "C6") => {
    const u = upload("/vocal/track-pitch", file, { fmin, fmax });
    return request<{ filename: string; size_bytes: number; pitch: PitchResult }>(u.url, u.init);
  },
  listTracks: (projectId?: number | null) => request<Track[]>(projectId ? `/tracks?project_id=${projectId}` : "/tracks"),
  uploadTrack: (file: File, opts: { title?: string; artist?: string; kind?: TrackKind; project_id?: number | null; hls?: boolean } = {}) =>
    request<Track>("/tracks", { method: "POST", body: form({ file, ...opts }) }),
  updateTrack: (id: string, patch: Partial<Pick<Track, "title" | "artist" | "kind" | "project_id" | "cover_image_id">>) =>
    request<Track>(`/tracks/${id}`, json(patch, "PATCH")),
  deleteTrack: (id: string) => request<void>(`/tracks/${id}`, { method: "DELETE" }),
  requestHls: (id: string) => request<Track>(`/tracks/${id}/hls`, { method: "POST" }),
  peaks: (id: string, level = 1024) => request<Peaks>(`/tracks/${id}/peaks?level=${level}`),
  streamUrl: (id: string, format: "auto" | "opus" | "aac" | "original" = "auto") => `${API_BASE}/tracks/${id}/stream?format=${format}`,
  hlsUrl: (id: string) => `${API_BASE}/tracks/${id}/hls/master.m3u8`,
  listImages: (projectId?: number | null) => request<ImageAsset[]>(projectId ? `/images?project_id=${projectId}` : "/images"),
  uploadImage: (file: File, meta: { credit: string; license: LicenseId; kind: ImageKind; project_id?: number | null; source_url?: string }) =>
    request<ImageAsset>("/images", { method: "POST", body: form({ file, ...meta }) }),
  updateImage: (id: string, patch: Partial<Pick<ImageAsset, "credit" | "license" | "kind" | "project_id" | "source_url">>) =>
    request<ImageAsset>(`/images/${id}`, json(patch, "PATCH")),
  deleteImage: (id: string) => request<void>(`/images/${id}`, { method: "DELETE" }),
  imageUrl: (id: string, size: "sm" | "md" | "lg" | "blur" = "md") => `${API_BASE}/images/${id}/${size}.webp`,
  analyzeLyrics: (text: string) => request<LyricsAnalysis>("/lyrics/analyze", json({ text })),
  agents: () => request<{ provider: ProviderStatus; agents: AgentInfo[] }>("/agents"),
  runAgent: (id: string, prompt: string, projectId?: number | null, context?: Record<string, unknown>) =>
    request<AgentRunResponse>(`/agents/${id}/run`, json({ prompt, project_id: projectId ?? null, context: context ?? null })),
};

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
