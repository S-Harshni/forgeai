import { cn } from "@/lib/utils";

const TONES = {
  ok: "text-ok border-ok/30 bg-ok/10", bad: "text-bad border-bad/30 bg-bad/10", warn: "text-warn border-warn/30 bg-warn/10",
  info: "text-info border-info/30 bg-info/10", accent: "text-accent border-accent/30 bg-accent/10",
  data: "text-data border-data/30 bg-data/10", muted: "text-muted border-strong bg-raised",
};
export function Badge({ tone = "muted", className, dot, children, ...p }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded border px-1.5 h-5 text-2xs font-medium whitespace-nowrap", TONES[tone], className)} {...p}>
      {dot && <span className={cn("size-1.5 rounded-full bg-current", dot === "pulse" && "animate-pulse2")} />}
      {children}
    </span>
  );
}
