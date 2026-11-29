/* App shell: navigation, routing, status, command palette. */
import { $, $$, api, esc, pretty, icon, state, loadRuns, getRun, completeRuns, STATIC, TYPE_LABEL, errorBox, loading } from "./core.js";
import { initDrawer, closeDrawer } from "./drawer.js";
import { renderHome } from "./pages/home.js";
import { renderAgents } from "./pages/agents.js";
import { renderRun, queueCase } from "./pages/run.js";
import { renderNew, renderBuild } from "./pages/build.js";
import { renderGuide } from "./pages/guide.js";

const TAB_ALIAS = { evals: "exam", optimizer: "repairs", chat: "try" }; // links from older versions

async function route() {
  clearInterval(state.poll);
  closeDrawer();
  document.body.classList.remove("menu-open");
  const [, page = "", name, tab] = location.hash.split("/");
  const main = $("#main");
  $$(".nav-links a").forEach((a) => a.toggleAttribute("aria-current", a.dataset.page === (page || "home") || (page === "run" && a.dataset.page === "agents")));
  window.scrollTo(0, 0);
  try {
    if (page === "new") renderNew(main);
    else if (page === "build") renderBuild(main, name);
    else if (page === "review") await renderGuide(main);
    else if (page === "agents") renderAgents(main);
    else if (page === "run" && name) {
      main.innerHTML = loading("Loading run report");
      const run = await getRun(name);
      renderRun(main, run, TAB_ALIAS[tab] || tab || "overview");
      document.title = `${pretty(name)} — ForgeAI`;
      return;
    } else await renderHome(main);
    document.title = { new: "Build an agent", build: "Building", review: "Reviewer guide", agents: "Agents" }[page] ? `${{ new: "Build an agent", build: "Building", review: "Reviewer guide", agents: "Agents" }[page]} — ForgeAI` : "ForgeAI — the agent that builds agents";
  } catch (e) { main.innerHTML = `<div class="page-head"><h1>That didn’t load</h1></div>${errorBox(e.message)}<p><a class="btn" href="#/">Back to home</a></p>`; }
  main.focus({ preventScroll: true });
}

async function status() {
  const el = $("#status");
  if (STATIC) { el.className = "status quiet"; el.innerHTML = `<span class="dot"></span>Static copy · recorded runs`; return; }
  try {
    const h = await api("/api/health");
    el.className = `status ${h.models_ready ? "ok" : "bad"}`;
    el.innerHTML = `<span class="dot"></span>${h.models_ready ? "Models online" : h.reachable ? "Models missing" : "Models offline"}`;
    el.title = `Generator ${h.gen_model} · judge ${h.judge_model}`;
  } catch { el.className = "status bad"; el.innerHTML = `<span class="dot"></span>Server unreachable`; }
}

/* ------------------------------------------------------- command palette */
const palette = { items: [], sel: 0, loaded: false };
async function buildIndex() {
  const items = [
    { kind: "Page", label: "Home", href: "#/" }, { kind: "Page", label: "Agents", href: "#/agents" },
    { kind: "Page", label: "Build an agent", href: "#/new" }, { kind: "Page", label: "Reviewer guide", href: "#/review" },
  ];
  for (const r of completeRuns()) {
    items.push({ kind: "Agent", label: pretty(r.name), sub: r.brief, href: `#/run/${r.name}` });
    for (const [t, l] of [["exam", "Exam"], ["repairs", "Repairs"], ["agent", "Agent definition"], ["try", "Try it"], ["report", "Full report"]])
      items.push({ kind: "Section", label: `${pretty(r.name)} › ${l}`, href: `#/run/${r.name}/${t}` });
  }
  palette.items = items;
  const runs = await Promise.all(completeRuns().map((r) => getRun(r.name).catch(() => null)));
  runs.filter(Boolean).forEach((run) => run.evals.forEach((c) => palette.items.push({
    kind: "Question", label: c.question, sub: `${pretty(run.name)} · ${c.id} · ${TYPE_LABEL[c.type]}`, href: `#/run/${run.name}/exam`, caseId: c.id })));
  palette.loaded = true;
}
function openPalette() {
  const d = $("#palette"); d.hidden = false; document.body.classList.add("no-scroll");
  const input = $("#pal-q"); input.value = ""; palette.sel = 0; drawPalette(); input.focus();
  if (!palette.loaded) buildIndex().then(drawPalette);
}
function closePalette() { $("#palette").hidden = true; document.body.classList.remove("no-scroll"); }
function matches() {
  const q = $("#pal-q").value.trim().toLowerCase();
  const list = !q ? palette.items.filter((i) => i.kind !== "Question" && i.kind !== "Section")
    : palette.items.filter((i) => `${i.label} ${i.sub || ""}`.toLowerCase().includes(q));
  return list.slice(0, 40);
}
function drawPalette() {
  const list = matches();
  palette.sel = Math.min(palette.sel, Math.max(0, list.length - 1));
  $("#pal-list").innerHTML = list.length ? list.map((i, n) => `
    <li role="option" id="pal-${n}" aria-selected="${n === palette.sel}" data-n="${n}"><span class="pk">${i.kind}</span>
      <span class="pl">${esc(i.label)}${i.sub ? `<span class="ps">${esc(i.sub)}</span>` : ""}</span></li>`).join("")
    : `<li class="pal-empty">${palette.loaded ? "Nothing matches." : "Indexing exam questions…"}</li>`;
  $("#pal-q").setAttribute("aria-activedescendant", list.length ? `pal-${palette.sel}` : "");
  $(`#pal-${palette.sel}`)?.scrollIntoView({ block: "nearest" });
}
function choose(n) {
  const i = matches()[n]; if (!i) return;
  closePalette();
  if (i.caseId) queueCase(i.caseId);
  if (location.hash === i.href) route(); else location.hash = i.href;
}
function initPalette() {
  $("#open-palette").addEventListener("click", openPalette);
  $("#pal-q").addEventListener("input", () => { palette.sel = 0; drawPalette(); });
  $("#pal-q").addEventListener("keydown", (e) => {
    const n = matches().length;
    if (e.key === "ArrowDown") { e.preventDefault(); palette.sel = (palette.sel + 1) % Math.max(n, 1); drawPalette(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); palette.sel = (palette.sel - 1 + n) % Math.max(n, 1); drawPalette(); }
    else if (e.key === "Enter") { e.preventDefault(); choose(palette.sel); }
  });
  $("#pal-list").addEventListener("click", (e) => { const li = e.target.closest("[data-n]"); if (li) choose(+li.dataset.n); });
  $("#palette").addEventListener("click", (e) => { if (e.target.id === "palette") closePalette(); });
  document.addEventListener("keydown", (e) => {
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
    if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) { e.preventDefault(); $("#palette").hidden ? openPalette() : closePalette(); }
    else if (e.key === "Escape" && !$("#palette").hidden) closePalette();
  });
}

/* ------------------------------------------------------------------ boot */
(async () => {
  initDrawer();
  initPalette();
  $("#menu-btn").addEventListener("click", () => {
    const open = document.body.classList.toggle("menu-open");
    $("#menu-btn").setAttribute("aria-expanded", open);
  });
  $("#pal-hint").textContent = navigator.platform.includes("Mac") ? "⌘K" : "Ctrl K";
  window.addEventListener("hashchange", route);
  await loadRuns();
  status();
  route();
  if (!STATIC) setInterval(async () => {
    const before = JSON.stringify(state.runs.map((r) => [r.name, r.complete, r.running]));
    await loadRuns();
    if (JSON.stringify(state.runs.map((r) => [r.name, r.complete, r.running])) !== before) palette.loaded = false;
  }, 20000);
})();
