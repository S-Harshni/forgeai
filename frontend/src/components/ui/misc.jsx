import NumberFlow from "@number-flow/react";
import { AlertTriangle, Inbox, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export const Panel = ({ className, ...p }) => <section className={cn("rounded-md border bg-panel", className)} {...p} />;
export function PanelHead({ title, sub, actions, className }) {
  return (
    <div className={cn("flex items-center justify-between gap-3 border-b px-4 h-10", className)}>
      <div className="flex min-w-0 items-baseline gap-2"><h2 className="text-sm font-semibold truncate">{title}</h2>{sub && <span className="text-xs text-faint truncate">{sub}</span>}</div>
      {actions && <div className="flex items-center gap-1.5 shrink-0">{actions}</div>}
    </div>
  );
}

/** KPI cell. value is a number (animated with NumberFlow) or a string. */
export function Kpi({ label, value, format, suffix, hint, tone, className }) {
  return (
    <div className={cn("px-4 py-3", className)}>
      <div className="label-xs">{label}</div>
      <div className={cn("mt-1 text-[22px] leading-7 font-semibold num", tone && `text-${tone}`)}>
        {typeof value === "number" ? <NumberFlow value={value} format={format} suffix={suffix} /> : (value ?? "—")}
      </div>
      {hint && <div className="mt-0.5 text-xs text-faint">{hint}</div>}
    </div>
  );
}

export const Loading = ({ label = "Loading", className }) => (
  <div role="status" className={cn("flex items-center gap-2 px-4 py-6 text-sm text-muted", className)}><Loader2 className="size-4 animate-spin text-accent" />{label}…</div>
);
export function Empty({ title, children, action, className }) {
  return (
    <div className={cn("flex flex-col items-center gap-2 px-6 py-10 text-center", className)}>
      <Inbox className="size-5 text-faint" /><div className="text-sm font-medium">{title}</div>
      {children && <div className="max-w-md text-xs text-muted">{children}</div>}{action}
    </div>
  );
}
export function ErrorNote({ children, action, className }) {
  return (
    <div role="alert" className={cn("flex items-start gap-2.5 rounded border border-bad/30 bg-bad/10 px-3 py-2.5 text-sm", className)}>
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-bad" /><div className="flex-1 text-fg/90">{children}</div>{action}
    </div>
  );
}
export function Note({ tone = "warn", icon: I = AlertTriangle, children, className }) {
  const t = { warn: "border-warn/30 bg-warn/10 [&>svg]:text-warn", info: "border-info/30 bg-info/10 [&>svg]:text-info", muted: "border-strong bg-raised [&>svg]:text-faint" }[tone];
  return <div className={cn("flex items-start gap-2.5 rounded border px-3 py-2.5 text-sm", t, className)}><I className="mt-0.5 size-4 shrink-0" /><div className="flex-1">{children}</div></div>;
}
export function Bar({ value, tone = "data", className }) {
  return <div className={cn("h-1.5 w-full rounded-full bg-raised overflow-hidden", className)}><div className={cn("h-full rounded-full", `bg-${tone}`)} style={{ width: `${Math.max(0, Math.min(1, value || 0)) * 100}%` }} /></div>;
}
export const Kbd = ({ children }) => <kbd className="rounded border border-strong bg-raised px-1 font-mono text-2xs text-muted">{children}</kbd>;
export const Mono = ({ className, ...p }) => <span className={cn("font-mono text-xs", className)} {...p} />;
export function KV({ rows, className }) {
  return (
    <dl className={cn("grid grid-cols-[minmax(110px,auto)_1fr] text-sm", className)}>
      {rows.map(([k, v], i) => (<div key={i} className="contents"><dt className="border-b border-border/70 py-1.5 pr-3 text-muted">{k}</dt><dd className="border-b border-border/70 py-1.5 font-mono text-xs text-right break-words self-center">{v}</dd></div>))}
    </dl>
  );
}
