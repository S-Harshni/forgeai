import { Check, CircleDashed, Loader2, X, MinusCircle } from "lucide-react";
import { cn, dur } from "@/lib/utils";

/** Renders progress.json exactly as the pipeline wrote it. */
export function StageList({ progress, compact }) {
  if (!progress) return <p className="px-4 py-3 text-xs text-faint">No stage-level progress was recorded for this build (built before progress tracking existed).</p>;
  return (
    <ol className="divide-y divide-border/70">
      {progress.stages.map((s, i) => {
        const I = { done: Check, running: Loader2, failed: X, skipped: MinusCircle }[s.status] || CircleDashed;
        return (
          <li key={s.id} className={cn("flex items-start gap-3 px-4", compact ? "py-1.5" : "py-2.5")}>
            <span className={cn("mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border",
              s.status === "done" && "border-ok/40 bg-ok/10 text-ok", s.status === "running" && "border-info/50 text-info",
              s.status === "failed" && "border-bad/50 bg-bad/10 text-bad", s.status === "skipped" && "border-strong text-faint",
              s.status === "pending" && "border-strong text-faint")}>
              <I className={cn("size-3", s.status === "running" && "animate-spin")} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-2xs text-faint">{String(i + 1).padStart(2, "0")}</span>
                <span className={cn("text-sm", s.status === "pending" ? "text-faint" : "text-fg", s.status === "running" && "font-medium")}>{s.label}</span>
                <span className="ml-auto font-mono text-2xs text-faint">{s.status === "running" ? "running" : dur(s.started_at, s.ended_at)}</span>
              </div>
              {s.detail && <div className={cn("mt-0.5 text-xs", s.status === "failed" ? "text-bad" : "text-muted")}>{s.detail}</div>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
