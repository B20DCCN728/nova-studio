import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { lazy, Suspense, useEffect } from "react";
import { createBrowserRouter, Outlet, RouterProvider, useLocation } from "react-router";
import { BeatDriver, CommandPalette, NowPlayingFullscreen, PlayerBar, RightPanel, Sidebar } from "./components/shell";
import { themeById } from "./lib/themes";
import { Home } from "./pages/Home";
import { Library } from "./pages/Library";

const tools = () => import("./pages/Tools");
const ProjectPage = lazy(() => import("./pages/ProjectPage").then((m) => ({ default: m.ProjectPage })));
const ProjectsPage = lazy(() => tools().then((m) => ({ default: m.ProjectsPage })));
const AnalyzePage = lazy(() => tools().then((m) => ({ default: m.AnalyzePage })));
const HarmonyPage = lazy(() => tools().then((m) => ({ default: m.HarmonyPage })));
const VocalPage = lazy(() => tools().then((m) => ({ default: m.VocalPage })));
const LyricsPage = lazy(() => tools().then((m) => ({ default: m.LyricsPage })));
const AgentsPage = lazy(() => tools().then((m) => ({ default: m.AgentsPage })));
const BeatsPage = lazy(() => import("./pages/Beats").then((m) => ({ default: m.BeatsPage })));
const ModelsPage = lazy(() => import("./pages/Models").then((m) => ({ default: m.ModelsPage })));
import { usePlayer } from "./store/player";
import { useUi } from "./store/ui";

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 10_000, refetchOnWindowFocus: false } } });

/** Applies the theme and tints the UI with the accent of whatever is playing. */
function ThemeDriver() {
  const theme = useUi((s) => s.theme);
  const item = usePlayer((s) => s.current());
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.style.setProperty("--dyn", item?.accent ?? themeById(theme).accent);
  }, [theme, item]);
  return null;
}

function Shortcuts() {
  const toggle = usePlayer((s) => s.toggle);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, select, [contenteditable]")) return;
      if (e.code === "Space") {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);
  return null;
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    document.querySelector(".main-scroll")?.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [pathname]);
  return null;
}

function Shell() {
  const rightPanel = useUi((s) => s.rightPanel);
  return (
    <div className={`shell ${rightPanel ? "with-right" : ""}`}>
      <Sidebar />
      <main className="main-scroll" id="main">
        <Suspense fallback={<div className="page-pad"><div className="shimmer" style={{ height: 280, borderRadius: 24 }} /></div>}>
          <Outlet />
        </Suspense>
      </main>
      {rightPanel && <RightPanel />}
      <PlayerBar />
      <NowPlayingFullscreen />
      <CommandPalette />
      <BeatDriver />
      <ThemeDriver />
      <Shortcuts />
      <ScrollToTop />
    </div>
  );
}

const router = createBrowserRouter([
  {
    path: "/",
    element: <Shell />,
    children: [
      { index: true, element: <Home /> },
      { path: "library", element: <Library /> },
      { path: "projects", element: <ProjectsPage /> },
      { path: "projects/:id", element: <ProjectPage /> },
      { path: "analyze", element: <AnalyzePage /> },
      { path: "harmony", element: <HarmonyPage /> },
      { path: "vocal", element: <VocalPage /> },
      { path: "lyrics", element: <LyricsPage /> },
      { path: "agents", element: <AgentsPage /> },
      { path: "beats", element: <BeatsPage /> },
      { path: "models", element: <ModelsPage /> },
      { path: "*", element: <Home /> },
    ],
  },
]);

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <RouterProvider router={router} />
      </MotionConfig>
    </QueryClientProvider>
  );
}
