/* Score-per-iteration chart: SVG with a hover/focus readout. */
import { esc, pct, CAT_LABEL } from "./core.js";

const SERIES = [
  { key: "overall", label: "Overall", cls: "s-overall" },
  { key: "dev", label: "Dev — drives decisions", cls: "s-dev" },
  { key: "holdout", label: "Held-out — reported only", cls: "s-hold", dash: true },
];

export function iterationChart(its) {
  const W = 760, H = 240, P = { l: 44, r: 20, t: 18, b: 34 };
  const n = Math.max(its.length - 1, 1);
  const x = (i) => P.l + (its.length === 1 ? 0.5 : i / n) * (W - P.l - P.r);
  const lo = Math.max(0, Math.floor(Math.min(...its.flatMap((it) => SERIES.map((s) => it.summary[s.key] ?? 1))) * 10) / 10 - 0.1);
  const y = (v) => P.t + (1 - (v - lo) / (1 - lo)) * (H - P.t - P.b);
  const ticks = [];
  for (let v = 1; v >= lo - 1e-9; v -= lo >= 0.5 ? 0.1 : 0.25) ticks.push(Math.round(v * 100) / 100);
  const grid = ticks.map((g) => `<line class="g" x1="${P.l}" x2="${W - P.r}" y1="${y(g)}" y2="${y(g)}"/><text class="ax" x="${P.l - 10}" y="${y(g) + 4}" text-anchor="end">${Math.round(g * 100)}</text>`).join("");
  const xs = its.map((it, i) => `<text class="ax" x="${x(i)}" y="${H - 10}" text-anchor="middle">${i === 0 ? "Baseline" : `Patch ${i}`}</text>`).join("");
  const lines = SERIES.map((s) => {
    const pts = its.map((it, i) => [x(i), y(it.summary[s.key] ?? 0)]);
    return `<polyline class="${s.cls}" points="${pts.map((p) => p.join(",")).join(" ")}"${s.dash ? ' stroke-dasharray="4 4"' : ""}/>` +
      pts.map((p, i) => `<circle class="${s.cls} ${its[i].kept === false ? "rev" : ""}" cx="${p[0]}" cy="${p[1]}" r="4"/>`).join("");
  }).join("");
  const hits = its.map((it, i) => `<rect class="hit" x="${x(i) - 30}" y="${P.t}" width="60" height="${H - P.t - P.b}" data-i="${i}" tabindex="0" aria-label="${esc(readout(it, i))}"/>`).join("");
  return `
    <figure class="chart" data-n="${its.length}">
      <div class="legend">${SERIES.map((s) => `<span><i class="${s.cls}"></i>${s.label}</span>`).join("")}<span><i class="rev-key"></i>Reverted patch</span></div>
      <div class="chart-wrap">
        <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Exam score after each repair iteration">${grid}${xs}${lines}<line class="cursor" x1="0" x2="0" y1="${P.t}" y2="${H - P.b}" hidden/>${hits}</svg>
        <div class="tip" hidden></div>
      </div>
      <figcaption>Score (%) after each iteration. A reverted patch is measured, then discarded — the next iteration starts from the last kept version.</figcaption>
    </figure>`;
}

function readout(it, i) {
  const s = it.summary;
  return `${i === 0 ? "Baseline" : `Patch ${i}`}: overall ${pct(s.overall)}, dev ${pct(s.dev)}, held-out ${pct(s.holdout)}${i ? `, ${it.kept ? "kept" : "reverted"}` : ""}`;
}

export function bindChart(root, its) {
  const fig = root.querySelector(".chart"); if (!fig) return;
  const svg = fig.querySelector("svg"), tip = fig.querySelector(".tip"), cur = fig.querySelector(".cursor");
  const show = (rect) => {
    const i = +rect.dataset.i, it = its[i], s = it.summary;
    const cx = +rect.getAttribute("x") + 30;
    cur.setAttribute("x1", cx); cur.setAttribute("x2", cx); cur.hidden = false;
    tip.innerHTML = `<div class="tip-h">${i === 0 ? "Baseline" : `Patch ${i}`}${i ? ` <span class="stamp ${it.kept ? "pass" : "fail"}">${it.kept ? "Kept" : "Reverted"}</span>` : ""}</div>
      ${i ? `<div class="tip-c">${esc(CAT_LABEL[it.category] || it.category)} — ${esc(it.change)}</div>` : `<div class="tip-c">The agent as first generated.</div>`}
      <dl><dt>Overall</dt><dd>${pct(s.overall)}</dd><dt>Dev</dt><dd>${pct(s.dev)}</dd><dt>Held-out</dt><dd>${pct(s.holdout)}</dd></dl>`;
    tip.hidden = false;
    const box = svg.getBoundingClientRect(), frac = cx / svg.viewBox.baseVal.width;
    tip.style.left = `${Math.min(Math.max(frac * box.width - tip.offsetWidth / 2, 0), box.width - tip.offsetWidth)}px`;
  };
  const hide = () => { tip.hidden = true; cur.hidden = true; };
  fig.querySelectorAll(".hit").forEach((r) => {
    r.addEventListener("mouseenter", () => show(r));
    r.addEventListener("focus", () => show(r));
    r.addEventListener("blur", hide);
  });
  svg.addEventListener("mouseleave", hide);
}
