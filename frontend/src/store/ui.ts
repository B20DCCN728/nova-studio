import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { ThemeId } from "../lib/themes";

interface UiState {
  theme: ThemeId;
  activeProjectId: number | null;
  rightPanel: boolean;
  nowPlayingOpen: boolean;
  paletteOpen: boolean;
  useHls: boolean;
  setTheme: (t: ThemeId) => void;
  setActiveProject: (id: number | null) => void;
  toggleRightPanel: () => void;
  setNowPlaying: (open: boolean) => void;
  setPalette: (open: boolean) => void;
  setUseHls: (v: boolean) => void;
}

export const useUi = create<UiState>()(
  persist(
    (set) => ({
      theme: "saigon-night",
      activeProjectId: null,
      rightPanel: true,
      nowPlayingOpen: false,
      paletteOpen: false,
      useHls: false,
      setTheme: (theme) => set({ theme }),
      setActiveProject: (activeProjectId) => set({ activeProjectId }),
      toggleRightPanel: () => set((s) => ({ rightPanel: !s.rightPanel })),
      setNowPlaying: (nowPlayingOpen) => set({ nowPlayingOpen }),
      setPalette: (paletteOpen) => set({ paletteOpen }),
      setUseHls: (useHls) => set({ useHls }),
    }),
    {
      name: "mas.ui",
      partialize: (s) => ({ theme: s.theme, activeProjectId: s.activeProjectId, rightPanel: s.rightPanel, useHls: s.useHls }),
    },
  ),
);
