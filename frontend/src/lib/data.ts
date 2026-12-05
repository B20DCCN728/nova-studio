import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ImageAsset, type Project, type ProjectInput, type Track } from "../api";
import { useUi } from "../store/ui";
import { artwork } from "./artwork";
import type { QueueItem } from "../store/player";

export const qk = {
  projects: ["projects"] as const,
  tracks: (pid?: number | null) => ["tracks", pid ?? "all"] as const,
  images: (pid?: number | null) => ["images", pid ?? "all"] as const,
  health: ["health"] as const,
};

export function useHealth() {
  return useQuery({ queryKey: qk.health, queryFn: api.health, refetchInterval: 30_000, retry: 1 });
}

export function useProjects() {
  return useQuery({ queryKey: qk.projects, queryFn: api.listProjects });
}

export function useTracks(projectId?: number | null) {
  return useQuery({
    queryKey: qk.tracks(projectId),
    queryFn: () => api.listTracks(projectId),
    // poll while something is still transcoding
    refetchInterval: (q) => ((q.state.data ?? []).some((t) => t.status === "processing" || t.hls_status === "processing") ? 1500 : false),
  });
}

export function useImages(projectId?: number | null) {
  return useQuery({ queryKey: qk.images(projectId), queryFn: () => api.listImages(projectId) });
}

export function useUpdateProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: ProjectInput }) => api.updateProject(id, patch),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.projects }),
  });
}

export function useInvalidate() {
  const qc = useQueryClient();
  return (keys: readonly unknown[][]) => Promise.all(keys.map((k) => qc.invalidateQueries({ queryKey: k })));
}

/** Image id stored on the project for a role, if it still exists. */
export function projectImageId(p: Project | null | undefined, role: "cover" | "artist"): string | null {
  const v = (p?.data as Record<string, unknown> | null)?.[`${role}_image_id`];
  return typeof v === "string" ? v : null;
}

export interface Visual {
  url: string;
  blur?: string;
  accent: string;
  dominant: string;
  generated: boolean;
  credit?: string;
  license?: string;
}

export function imageVisual(img: ImageAsset, size: "sm" | "md" | "lg" = "md"): Visual {
  return {
    url: api.imageUrl(img.id, size),
    blur: api.imageUrl(img.id, "blur"),
    accent: img.palette?.accent ?? "#ff3cac",
    dominant: img.palette?.dominant ?? "#111",
    generated: false,
    credit: img.credit,
    license: img.license,
  };
}

/** Resolve artwork for a project: uploaded cover > generated art for the active theme. */
export function useProjectVisual(p: Project | null | undefined, role: "cover" | "artist" = "cover", size: "sm" | "md" | "lg" = "md"): Visual {
  const theme = useUi((s) => s.theme);
  const { data: images } = useImages();
  const id = projectImageId(p, role) ?? (role === "artist" ? null : projectImageId(p, "artist"));
  const img = id ? images?.find((i) => i.id === id) : undefined;
  if (img) return imageVisual(img, size);
  const art = artwork(`project:${p?.id ?? "none"}:${p?.name ?? ""}:${role}`, theme, role === "artist" ? "hero" : "cover");
  return { url: art.url, accent: art.accent, dominant: art.colors[2], generated: true };
}

export function trackVisual(t: Track, projects: Project[] | undefined, images: ImageAsset[] | undefined, theme: string): Visual {
  const imgId = t.cover_image_id ?? projectImageId(projects?.find((p) => p.id === t.project_id), "cover");
  const img = imgId ? images?.find((i) => i.id === imgId) : undefined;
  if (img) return imageVisual(img, "sm");
  const project = projects?.find((p) => p.id === t.project_id);
  const seed = project ? `project:${project.id}:${project.name}:cover` : `track:${t.id}`;
  const art = artwork(seed, theme as never);
  return { url: art.url, accent: art.accent, dominant: art.colors[2], generated: true };
}

export function useQueueBuilder() {
  const theme = useUi((s) => s.theme);
  const { data: projects } = useProjects();
  const { data: images } = useImages();
  return (tracks: Track[]): QueueItem[] =>
    tracks.map((t) => {
      const v = trackVisual(t, projects, images, theme);
      return { track: t, art: v.url, accent: v.generated ? undefined : v.accent, subtitle: projects?.find((p) => p.id === t.project_id)?.name ?? t.kind };
    });
}

export function stripDiacritics(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();
}
