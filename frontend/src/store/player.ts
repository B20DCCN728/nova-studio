// Global audio engine: one <audio> element for the whole app (music keeps playing across
// page transitions), wired into Web Audio for visualisers, with HLS via hls.js when enabled,
// Media Session controls and next-track preloading.
import { create } from "zustand";
import { api, type Track } from "../api";
import { useUi } from "./ui";

export interface QueueItem {
  track: Track;
  art: string; // image URL (uploaded cover or generated artwork data URL)
  subtitle: string;
  accent?: string;
}

interface PlayerState {
  queue: QueueItem[];
  index: number;
  isPlaying: boolean;
  duration: number;
  buffering: boolean;
  volume: number;
  muted: boolean;
  source: "progressive" | "hls";
  error: string | null;
  current: () => QueueItem | null;
  playQueue: (items: QueueItem[], start?: number) => void;
  toggle: () => void;
  next: () => void;
  prev: () => void;
  seek: (sec: number) => void;
  setVolume: (v: number) => void;
  toggleMute: () => void;
}

const audio = typeof window !== "undefined" ? new Audio() : (null as unknown as HTMLAudioElement);
if (audio) {
  audio.preload = "auto";
  audio.crossOrigin = "anonymous";
}
const preloader = typeof window !== "undefined" ? new Audio() : null;
if (preloader) preloader.preload = "auto";

let ctx: AudioContext | null = null;
let analyser: AnalyserNode | null = null;
let hls: { destroy: () => void } | null = null;

export const getAudio = () => audio;
export function getAnalyser(): AnalyserNode | null {
  return analyser;
}

function ensureGraph() {
  if (ctx || !audio) return;
  try {
    ctx = new AudioContext();
    const src = ctx.createMediaElementSource(audio);
    analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.82;
    src.connect(analyser);
    analyser.connect(ctx.destination);
  } catch {
    ctx = null;
    analyser = null;
  }
}

async function attachSource(track: Track, wantHls: boolean): Promise<"progressive" | "hls"> {
  hls?.destroy();
  hls = null;
  if (wantHls && track.hls_status === "ready") {
    const url = api.hlsUrl(track.id);
    if (audio.canPlayType("application/vnd.apple.mpegurl")) {
      audio.src = url;
      return "hls";
    }
    const { default: Hls } = await import("hls.js");
    if (Hls.isSupported()) {
      const h = new Hls({ maxBufferLength: 30 });
      h.loadSource(url);
      h.attachMedia(audio);
      hls = h;
      return "hls";
    }
  }
  audio.src = api.streamUrl(track.id);
  return "progressive";
}

function updateMediaSession(item: QueueItem | null, state: PlayerState) {
  if (!("mediaSession" in navigator)) return;
  if (!item) {
    navigator.mediaSession.metadata = null;
    return;
  }
  navigator.mediaSession.metadata = new MediaMetadata({
    title: item.track.title,
    artist: item.track.artist ?? item.subtitle,
    album: "Music AI Studio",
    artwork: [{ src: item.art, sizes: "512x512" }],
  });
  const ms = navigator.mediaSession;
  ms.setActionHandler("play", () => state.toggle());
  ms.setActionHandler("pause", () => state.toggle());
  ms.setActionHandler("nexttrack", () => usePlayer.getState().next());
  ms.setActionHandler("previoustrack", () => usePlayer.getState().prev());
  ms.setActionHandler("seekto", (d) => d.seekTime != null && usePlayer.getState().seek(d.seekTime));
}

function preloadNext(queue: QueueItem[], index: number) {
  const nxt = queue[index + 1];
  if (preloader && nxt && nxt.track.status === "ready") preloader.src = api.streamUrl(nxt.track.id);
}

export const usePlayer = create<PlayerState>()((set, get) => {
  async function load(index: number, autoplay = true) {
    const item = get().queue[index];
    if (!item) return;
    set({ index, error: null, buffering: true, duration: item.track.duration_seconds ?? 0 });
    const source = await attachSource(item.track, useUi.getState().useHls);
    set({ source });
    updateMediaSession(item, get());
    preloadNext(get().queue, index);
    if (autoplay) {
      ensureGraph();
      if (ctx?.state === "suspended") await ctx.resume();
      try {
        await audio.play();
      } catch (e) {
        set({ isPlaying: false, error: (e as Error).message });
      }
    }
  }

  if (audio) {
    audio.addEventListener("play", () => set({ isPlaying: true }));
    audio.addEventListener("pause", () => set({ isPlaying: false }));
    audio.addEventListener("waiting", () => set({ buffering: true }));
    audio.addEventListener("playing", () => set({ buffering: false }));
    audio.addEventListener("canplay", () => set({ buffering: false }));
    audio.addEventListener("loadedmetadata", () => Number.isFinite(audio.duration) && set({ duration: audio.duration }));
    audio.addEventListener("ended", () => {
      const { index, queue } = get();
      if (index < queue.length - 1) void load(index + 1);
      else set({ isPlaying: false });
    });
    audio.addEventListener("error", () => set({ error: "Playback error. Is the track still processing?", buffering: false }));
  }

  return {
    queue: [],
    index: -1,
    isPlaying: false,
    duration: 0,
    buffering: false,
    volume: 0.9,
    muted: false,
    source: "progressive",
    error: null,
    current: () => get().queue[get().index] ?? null,
    playQueue: (items, start = 0) => {
      const playable = items.filter((i) => i.track.status === "ready");
      if (!playable.length) return;
      const target = items[start];
      const idx = Math.max(0, playable.findIndex((i) => i.track.id === target?.track.id));
      const cur = get().current();
      if (cur && target && cur.track.id === target.track.id) {
        get().toggle();
        return;
      }
      set({ queue: playable });
      void load(idx);
    },
    toggle: () => {
      if (!audio.src) {
        if (get().queue.length) void load(Math.max(0, get().index));
        return;
      }
      ensureGraph();
      if (ctx?.state === "suspended") void ctx.resume();
      if (audio.paused) void audio.play().catch((e: Error) => set({ error: e.message }));
      else audio.pause();
    },
    next: () => {
      const { index, queue } = get();
      if (index < queue.length - 1) void load(index + 1);
    },
    prev: () => {
      const { index } = get();
      if (audio.currentTime > 3 || index === 0) audio.currentTime = 0;
      else void load(index - 1);
    },
    seek: (sec) => {
      if (Number.isFinite(sec)) audio.currentTime = Math.max(0, Math.min(sec, get().duration || sec));
    },
    setVolume: (v) => {
      audio.volume = Math.max(0, Math.min(1, v));
      set({ volume: audio.volume, muted: false });
      audio.muted = false;
    },
    toggleMute: () => {
      audio.muted = !audio.muted;
      set({ muted: audio.muted });
    },
  };
});

/** Re-attach the current track's source (e.g. after toggling HLS) keeping the position. */
export async function reloadCurrent() {
  const s = usePlayer.getState();
  const item = s.current();
  if (!item) return;
  const pos = audio.currentTime;
  const wasPlaying = !audio.paused;
  const source = await attachSource(item.track, useUi.getState().useHls);
  usePlayer.setState({ source });
  const resume = () => {
    audio.currentTime = pos;
    if (wasPlaying) void audio.play();
    audio.removeEventListener("loadedmetadata", resume);
  };
  audio.addEventListener("loadedmetadata", resume);
}
