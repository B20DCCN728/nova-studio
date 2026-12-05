import { useEffect, useState } from "react";

export type ApiState = "checking" | "ok" | "down";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

export function useApiHealth(): ApiState {
  const [state, setState] = useState<ApiState>("checking");
  useEffect(() => {
    const controller = new AbortController();
    fetch(`${API_URL}/health`, { signal: controller.signal })
      .then((response) => setState(response.ok ? "ok" : "down"))
      .catch(() => {
        if (!controller.signal.aborted) setState("down");
      });
    return () => controller.abort();
  }, []);
  return state;
}
