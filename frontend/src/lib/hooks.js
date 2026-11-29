import { useCallback, useEffect, useRef, useState } from "react";
import { api, getRun } from "./api";

/** Fetch with loading/error/reload. */
export function useApi(path, deps = []) {
  const [state, set] = useState({ data: null, error: null, loading: true });
  const load = useCallback(async () => {
    if (!path) return set({ data: null, error: null, loading: false });
    set((s) => ({ ...s, loading: true, error: null }));
    try { set({ data: await api(path), error: null, loading: false }); }
    catch (e) { set({ data: null, error: e.message, loading: false }); }
  }, [path]);
  useEffect(() => { load(); }, [load, ...deps]);
  return { ...state, reload: load };
}

export function useRun(name) {
  const [state, set] = useState({ run: null, error: null, loading: !!name });
  const load = useCallback(async (fresh) => {
    if (!name) return set({ run: null, error: null, loading: false });
    set((s) => ({ ...s, loading: true, error: null }));
    try { set({ run: await getRun(name, fresh), error: null, loading: false }); }
    catch (e) { set({ run: null, error: e.message, loading: false }); }
  }, [name]);
  useEffect(() => { load(); }, [load]);
  return { ...state, reload: () => load(true) };
}

/** Poll a function every `ms` while `active`. */
export function usePoll(fn, ms, active) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!active) return;
    let stop = false;
    const tick = async () => { if (!stop) { await ref.current(); if (!stop) t = setTimeout(tick, ms); } };
    let t = setTimeout(tick, 0);
    return () => { stop = true; clearTimeout(t); };
  }, [ms, active]);
}
