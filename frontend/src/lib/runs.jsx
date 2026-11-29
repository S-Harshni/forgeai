import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, STATIC } from "./api";

/** App-wide list of builds + model health, refreshed while anything is running. */
const Ctx = createContext(null);
export function RunsProvider({ children }) {
  const [runs, setRuns] = useState(null);
  const [health, setHealth] = useState(null);
  const [error, setError] = useState(null);
  const refresh = useCallback(async () => {
    try { setRuns(await api("/api/runs")); setError(null); } catch (e) { setError(e.message); setRuns((r) => r || []); }
  }, []);
  useEffect(() => {
    refresh();
    api("/api/health").then(setHealth).catch(() => setHealth({ error: true }));
  }, [refresh]);
  useEffect(() => {
    if (STATIC) return;
    const busy = runs?.some((r) => r.status === "running");
    const t = setInterval(refresh, busy ? 4000 : 20000);
    return () => clearInterval(t);
  }, [runs, refresh]);
  return <Ctx.Provider value={{ runs, health, error, refresh }}>{children}</Ctx.Provider>;
}
export const useRuns = () => useContext(Ctx);
export const completeRuns = (runs) => (runs || []).filter((r) => r.complete);
