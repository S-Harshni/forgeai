/* The agent ledger: every agent the factory produced, sortable and searchable. */
import { $, esc, pct, pretty, icon, stamp, sortRows, sortHeader, bindSort, empty, completeRuns, state, TOOL_LABEL } from "../core.js";

const getters = {
  name: (r) => pretty(r.name), final: (r) => r.score ?? -1, holdout: (r) => r.holdout ?? -1,
  cases: (r) => r.cases ?? 0, gaps: (r) => (r.gaps || []).length,
};

export function ledger(root, { controls = true, limit = 0 } = {}) {
  const ui = (root._ledger ||= { q: "", tool: "all", sort: { key: "final", dir: "desc" } });
  const draw = () => {
    const all = state.runs;
    const building = all.filter((r) => r.running);
    let rows = completeRuns().filter((r) => {
      const hay = `${pretty(r.name)} ${r.brief} ${(r.tools || []).join(" ")}`.toLowerCase();
      return (!ui.q || hay.includes(ui.q.toLowerCase())) &&
        (ui.tool === "all" || (ui.tool === "none" ? !r.tools.length : r.tools.includes(ui.tool)));
    });
    rows = sortRows(rows, ui.sort, getters);
    if (limit) rows = rows.slice(0, limit);
    const toolsUsed = [...new Set(completeRuns().flatMap((r) => r.tools))];
    root.innerHTML = `
      ${controls ? `<div class="toolbar">
        <label class="field search">${icon("search")}<span class="sr-only">Search agents</span>
          <input type="search" value="${esc(ui.q)}" placeholder="Search briefs, names, tools" data-k="q"></label>
        <label class="field select"><span>Tools</span>
          <select data-k="tool"><option value="all">Any</option><option value="none"${ui.tool === "none" ? " selected" : ""}>Documents only</option>
          ${toolsUsed.map((t) => `<option value="${t}"${ui.tool === t ? " selected" : ""}>${TOOL_LABEL[t] || t}</option>`).join("")}</select></label>
        <span class="count">${rows.length} of ${completeRuns().length}</span>
      </div>` : ""}
      ${building.map((r) => `<a class="building-row" href="#/build/${r.name}"><span class="pulse"></span><b>${esc(pretty(r.name))}</b> is being built — watch it live ${icon("arrow", "sm")}</a>`).join("")}
      ${rows.length ? `<div class="table-scroll"><table class="tbl ledger">
        <thead><tr>${sortHeader("name", "Agent", ui.sort)}<th>Tools attached</th>${sortHeader("cases", "Exam", ui.sort, "num")}${sortHeader("gaps", "Gaps refused", ui.sort, "num")}${sortHeader("final", "Final", ui.sort, "num")}${sortHeader("holdout", "Held-out", ui.sort, "num")}</tr></thead>
        <tbody>${rows.map((r) => `
          <tr data-href="#/run/${r.name}" tabindex="0">
            <td class="l-name"><a href="#/run/${r.name}">${esc(pretty(r.name))}</a><span class="l-brief">${esc(firstSentence(r.brief))}</span></td>
            <td>${r.tools.length ? r.tools.map((t) => `<span class="tag">${esc(TOOL_LABEL[t] || t)}</span>`).join("") : `<span class="muted-s">Documents only</span>`}</td>
            <td class="num">${r.cases}</td>
            <td class="num">${(r.gaps || []).length ? `<span title="${esc(r.gaps.join(", "))}">${r.gaps.length}</span>` : `<span class="muted-s">0</span>`}</td>
            <td class="num big">${pct(r.score)}</td>
            <td class="num">${pct(r.holdout)}</td>
          </tr>`).join("")}</tbody></table></div>`
        : empty("No agents match", "Try a different search or tool filter.", `<button class="btn" data-clear>Clear filters</button>`)}`;
    if (controls) {
      root.querySelectorAll("[data-k]").forEach((el) => el.addEventListener(el.tagName === "SELECT" ? "change" : "input", () => {
        ui[el.dataset.k] = el.value;
        const pos = el.selectionStart; draw();
        const again = root.querySelector(`[data-k="${el.dataset.k}"]`); again.focus();
        if (pos != null && again.setSelectionRange) again.setSelectionRange(pos, pos);
      }));
      root.querySelector("[data-clear]")?.addEventListener("click", () => { ui.q = ""; ui.tool = "all"; draw(); });
    }
    bindSort(root, ui.sort, draw);
    root.querySelectorAll("tr[data-href]").forEach((tr) => {
      tr.addEventListener("click", (e) => { if (!e.target.closest("a")) location.hash = tr.dataset.href; });
      tr.addEventListener("keydown", (e) => { if (e.key === "Enter") location.hash = tr.dataset.href; });
    });
  };
  draw();
}

const firstSentence = (s) => { const m = (s || "").match(/^.*?[.!?](\s|$)/); return (m ? m[0] : s || "").trim(); };

export function renderAgents(main) {
  main.innerHTML = `
    <header class="page-head">
      <p class="kicker">Index</p>
      <h1>Agents</h1>
      <p class="dek">Every agent the factory has produced, with the exam it wrote for itself and the score it earned. Gaps refused are requested topics the documents couldn’t support.</p>
    </header>
    <section id="ledger"></section>`;
  ledger($("#ledger", main), { controls: true });
}
