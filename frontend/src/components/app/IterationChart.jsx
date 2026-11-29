import { useState } from "react";
import { pct, CAT_LABEL } from "@/lib/utils";

const SERIES = [
  { key: "overall", label: "Overall", color: "hsl(var(--fg))" },
  { key: "dev", label: "Dev (drives decisions)", color: "hsl(var(--accent))" },
  { key: "holdout", label: "Held-out (reported only)", color: "hsl(var(--data))", dash: "4 4" },
];

/** Score per optimization iteration; hover or focus a column for the exact numbers. */
export default function IterationChart({ iterations }) {
  const [hover, setHover] = useState(null);
  const its = iterations || [];
  if (!its.length) return null;
  const W = 720, H = 220, P = { l: 40, r: 16, t: 14, b: 30 };
  const n = Math.max(its.length - 1, 1);
  const x = (i) => P.l + (its.length === 1 ? 0.5 : i / n) * (W - P.l - P.r);
  const vals = its.flatMap((it) => SERIES.map((s) => it.summary[s.key] ?? 1));
  const lo = Math.max(0, Math.floor(Math.min(...vals) * 10) / 10 - 0.1);
  const y = (v) => P.t + (1 - (v - lo) / (1 - lo || 1)) * (H - P.t - P.b);
  const ticks = []; for (let v = 1; v >= lo - 1e-9; v -= 0.1) ticks.push(Math.round(v * 10) / 10);
  const h = hover != null ? its[hover] : null;
  return (
    <figure className="relative">
      <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        {SERIES.map((s) => <span key={s.key} className="inline-flex items-center gap-1.5"><svg width="16" height="4"><line x1="0" x2="16" y1="2" y2="2" stroke={s.color} strokeWidth="2" strokeDasharray={s.dash} /></svg>{s.label}</span>)}
        <span className="inline-flex items-center gap-1.5"><svg width="10" height="10"><circle cx="5" cy="5" r="3.5" fill="hsl(var(--panel))" stroke="hsl(var(--muted))" strokeWidth="1.5" /></svg>Reverted patch</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Evaluation score after each optimization iteration">
        {ticks.map((t) => <g key={t}><line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="hsl(var(--border))" /><text x={P.l - 8} y={y(t) + 4} textAnchor="end" className="fill-faint font-mono" fontSize="10">{Math.round(t * 100)}</text></g>)}
        {its.map((it, i) => <text key={i} x={x(i)} y={H - 10} textAnchor="middle" className="fill-faint font-mono" fontSize="10">{i === 0 ? "baseline" : `iter ${i}`}</text>)}
        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={P.t} y2={H - P.b} stroke="hsl(var(--border-strong))" strokeDasharray="2 3" />}
        {SERIES.map((s) => (
          <g key={s.key}>
            <polyline fill="none" stroke={s.color} strokeWidth="1.8" strokeDasharray={s.dash} points={its.map((it, i) => `${x(i)},${y(it.summary[s.key] ?? 0)}`).join(" ")} />
            {its.map((it, i) => <circle key={i} cx={x(i)} cy={y(it.summary[s.key] ?? 0)} r="3.5" fill={it.kept === false ? "hsl(var(--panel))" : s.color} stroke={s.color} strokeWidth="1.5" />)}
          </g>
        ))}
        {its.map((it, i) => (
          <rect key={i} x={x(i) - 28} y={P.t} width="56" height={H - P.t - P.b} fill="transparent" tabIndex={0}
            aria-label={`${i ? `Iteration ${i}` : "Baseline"}: overall ${pct(it.summary.overall)}, dev ${pct(it.summary.dev)}, held-out ${pct(it.summary.holdout)}`}
            onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} className="cursor-crosshair focus:outline-none" />
        ))}
      </svg>
      {h && (
        <div className="pointer-events-none absolute top-8 z-10 w-60 rounded border border-strong bg-raised p-2.5 text-xs shadow-xl shadow-black/50"
          style={{ left: `clamp(0px, calc(${(x(hover) / W) * 100}% - 120px), calc(100% - 240px))` }}>
          <div className="mb-1 flex items-center justify-between font-medium">{hover ? `Iteration ${hover}` : "Baseline"}
            {hover > 0 && <span className={h.kept ? "text-ok" : "text-bad"}>{h.kept ? "kept" : "reverted"}</span>}</div>
          {hover > 0 && <div className="mb-1.5 text-muted">{CAT_LABEL[h.category]}: {h.change}</div>}
          <div className="grid grid-cols-3 gap-1 font-mono">{SERIES.map((s) => <div key={s.key}><div className="text-faint text-2xs">{s.key}</div>{pct(h.summary[s.key])}</div>)}</div>
        </div>
      )}
    </figure>
  );
}
