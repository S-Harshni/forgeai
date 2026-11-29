/* Shared state, data access, formatting and small UI helpers. */
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const pct = (x) => (x == null ? "—" : `${Math.round(x * 100)}%`);

export const TYPE_LABEL = { answerable: "Answerable", multi_doc: "Multi-document", ambiguous: "Ambiguous", out_of_scope: "Out of scope" };
export const CAT_LABEL = { retrieval_miss: "Retrieval miss", prompt_defect: "Prompt defect", hallucination: "Hallucination", wrong_refusal: "Wrong refusal" };
export const TOOL_LABEL = { csv_lookup: "CSV lookup", calculator: "Calculator", current_date: "Current date", weather: "Weather" };
export const STAGES = ["Documents", "Intake", "Groundability", "Agent", "Exam", "Judge & repair", "Report"];
export const GH = "https://github.com/S-Harshni/forgeai/blob/main/";
export const GHT = "https://github.com/S-Harshni/forgeai/tree/main/";
export const LIVE_URL = "https://forgeai-frk3.onrender.com";
export const STATIC = !!window.FORGE_STATIC; // GitHub Pages build: recorded runs, no model behind it

export const state = { runs: [], cache: {}, chats: {}, poll: null };

const ACRONYMS = new Set(["hr", "it", "ai", "api", "csv", "qa", "faq", "ui", "id"]);
export const pretty = (n) => n.replace(/^selftest_/, "").split(/[_\s]+/).filter(Boolean)
  .map((w, i) => (ACRONYMS.has(w.toLowerCase()) ? w.toUpperCase() : i === 0 ? w[0].toUpperCase() + w.slice(1) : w)).join(" ");

/* ---------------------------------------------------------------- data */
export async function getJSON(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(r.statusText);
  return r.json();
}
export async function api(path, opts) {
  if (STATIC) return staticApi(path, opts);
  const r = await fetch(path, opts);
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).detail || r.statusText);
  return r.json();
}
const qnorm = (q) => q.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
async function staticApi(path, opts) {
  if (path === "/api/runs") return getJSON("data/runs.json");
  if (path === "/api/health") return { static: true };
  if (path === "/api/samples") return getJSON("data/samples.json");
  let m = path.match(/^\/api\/runs\/([\w-]+)$/);
  if (m) return getJSON(`data/runs/${m[1]}.json`);
  m = path.match(/^\/api\/runs\/([\w-]+)\/chat$/);
  if (m) {
    const run = await getRun(m[1]);
    const q = qnorm(JSON.parse(opts.body).question);
    const t = run.transcripts.find((x) => qnorm(x.question) === q);
    if (!t) throw new Error("This copy of the site replays recorded answers only — pick one of the suggested questions, or ask anything on the live app.");
    return { ...t, replay: true, latency_ms: 0,
      sources: (t.citations || []).map((c) => ({ id: c, text: run.chunks?.[c] || (t.tool_calls || []).find((x) => `tool:${x.tool}` === c)?.result || "" })) };
  }
  throw new Error("Not available on this static copy of the site.");
}
export async function loadRuns() {
  try { state.runs = await api("/api/runs"); } catch { state.runs = []; }
  return state.runs;
}
export async function getRun(name, fresh) {
  if (fresh || !state.cache[name]) state.cache[name] = await api(`/api/runs/${name}`);
  return state.cache[name];
}
export const completeRuns = () => state.runs.filter((r) => r.complete);
export function finalOf(run) {
  const its = run.iterations || [];
  const kept = its.filter((i) => i.kept !== false);
  return (kept[kept.length - 1] || its[0] || {}).summary;
}

/* ----------------------------------------------------------- ui bits */
const ICONS = {
  search: '<circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5L14 14"/>',
  arrow: '<path d="M3 8h10M9 4l4 4-4 4"/>',
  ext: '<path d="M6 3H3v10h10v-3M9 3h4v4M13 3L7 9"/>',
  close: '<path d="M4 4l8 8M12 4l-8 8"/>',
  menu: '<path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11"/>',
  check: '<path d="M3 8.5l3 3 7-7"/>',
  copy: '<rect x="5" y="5" width="8" height="8" rx="1"/><path d="M3 10.5V3h7.5"/>',
  download: '<path d="M8 2.5v8M4.5 7L8 10.5 11.5 7M3 13.5h10"/>',
  doc: '<path d="M4 2h5l3 3v9H4z"/><path d="M9 2v3h3"/>',
  file: '<path d="M4 2h5l3 3v9H4z"/>',
  sort: '<path d="M5 6l3-3 3 3M5 10l3 3 3-3"/>',
  up: '<path d="M5 9.5l3-3 3 3"/>', down: '<path d="M5 6.5l3 3 3-3"/>',
  upload: '<path d="M8 11V2.5M4.5 6L8 2.5 11.5 6M3 13.5h10"/>',
  play: '<path d="M5 3.5v9l7-4.5z"/>',
  github: '<path d="M8 1.5a6.5 6.5 0 00-2 12.7c.3 0 .4-.2.4-.3v-1.2c-1.8.4-2.2-.8-2.2-.8-.3-.8-.7-1-.7-1-.6-.4 0-.4 0-.4.7 0 1 .7 1 .7.6 1 1.6.7 2 .5 0-.4.2-.7.4-.9-1.4-.2-3-.7-3-3.2 0-.7.3-1.3.7-1.7-.1-.2-.3-.9 0-1.8 0 0 .6-.2 1.8.7a6 6 0 013.2 0c1.2-.9 1.8-.7 1.8-.7.3.9.1 1.6 0 1.8.4.4.7 1 .7 1.7 0 2.5-1.5 3-3 3.2.3.2.5.6.5 1.2v1.8c0 .2.1.4.4.3A6.5 6.5 0 008 1.5z"/>',
};
export const icon = (k, cls = "") => `<svg class="ic ${cls}" viewBox="0 0 16 16" aria-hidden="true">${ICONS[k] || ""}</svg>`;

/** Inspection-style status stamp. kind: pass | fail | warn | info | quiet */
export const stamp = (text, kind = "quiet", title = "") => `<span class="stamp ${kind}"${title ? ` title="${esc(title)}"` : ""}>${esc(text)}</span>`;

export function toast(msg, kind = "info") {
  const t = document.createElement("div");
  t.className = `toast ${kind}`;
  t.setAttribute("role", "status");
  t.textContent = msg;
  document.body.appendChild(t);
  requestAnimationFrame(() => t.classList.add("in"));
  setTimeout(() => { t.classList.remove("in"); setTimeout(() => t.remove(), 300); }, 2600);
}

export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast("Copied to clipboard", "pass"); }
  catch { toast("Couldn’t access the clipboard", "fail"); }
}

/** Sortable, searchable table helper: returns rows sorted by state.sort {key, dir}. */
export function sortRows(rows, sort, getters) {
  if (!sort?.key) return rows;
  const g = getters[sort.key];
  return [...rows].sort((a, b) => {
    const x = g(a), y = g(b);
    const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
    return sort.dir === "desc" ? -c : c;
  });
}
export const sortHeader = (key, label, sort, cls = "") =>
  `<th class="${cls}" aria-sort="${sort.key === key ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}">
     <button class="th-sort" data-sort="${key}">${label}${icon(sort.key === key ? (sort.dir === "asc" ? "up" : "down") : "sort", "sm")}</button></th>`;
export function bindSort(root, sort, redraw) {
  root.querySelectorAll("[data-sort]").forEach((b) => b.addEventListener("click", () => {
    const k = b.dataset.sort;
    sort.dir = sort.key === k && sort.dir === "desc" ? "asc" : sort.key === k ? "desc" : "desc";
    sort.key = k;
    redraw();
  }));
}

export const loading = (label = "Loading") => `<div class="loading" role="status"><span class="spinner"></span>${esc(label)}…</div>`;
export const empty = (title, body = "", action = "") => `<div class="empty"><div class="empty-t">${esc(title)}</div>${body ? `<p>${body}</p>` : ""}${action}</div>`;
export const errorBox = (msg) => `<div class="alert fail" role="alert"><b>Something went wrong.</b> ${esc(msg)}</div>`;
