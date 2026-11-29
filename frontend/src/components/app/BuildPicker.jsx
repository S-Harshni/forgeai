import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Select } from "@/components/ui/select";
import { useRuns, completeRuns } from "@/lib/runs";
import { pretty } from "@/lib/utils";

/** Selects which build an inspection page shows; keeps it in the URL. */
export function useBuildParam(name, base) {
  const { runs } = useRuns();
  const nav = useNavigate();
  const done = completeRuns(runs);
  const current = name && done.some((r) => r.name === name) ? name : null;
  useEffect(() => {
    if (!name && done.length) nav(`${base}/${done[0].name}`, { replace: true });
  }, [name, done.length, base, nav]);
  return { current, done, runs };
}

export function BuildPicker({ value, base, suffix = "" }) {
  const { runs } = useRuns();
  const nav = useNavigate();
  const done = completeRuns(runs);
  if (!done.length) return null;
  return (
    <Select label="Build" value={value || ""} onChange={(v) => nav(`${base}/${v}${suffix}`)} triggerClass="min-w-[240px]"
      options={done.map((r) => ({ value: r.name, label: `${r.build_id} · ${pretty(r.name)}${r.demo ? " (demo)" : ""}` }))} />
  );
}
