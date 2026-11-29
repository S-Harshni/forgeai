/* A run report: overview, exam, repairs, agent definition, conversation, full report. */
import { $, esc, pct, pretty, icon, stamp, finalOf, sortRows, sortHeader, bindSort, empty, copyText,
  TYPE_LABEL, CAT_LABEL, TOOL_LABEL, STAGES } from "../core.js";
import { iterationChart, bindChart } from "../chart.js";
import { mountConversation } from "../conversation.js";
import { openDrawer } from "../drawer.js";

const TABS = [["overview", "Overview"], ["exam", "Exam"], ["repairs", "Repairs"], ["agent", "Agent definition"], ["try", "Try it"], ["report", "Full report"]];

export function renderRun(main, run, tab) {
  if (!TABS.some(([k]) => k === tab)) tab = "overview";
  const fin = finalOf(run);
  const base = run.iterations?.[0]?.summary;
  const u = run.usage || {}, cal = run.calibration || {};
  const counts = { exam: run.evals.length, repairs: Math.max(0, run.iterations.length - 1) };
  const d = fin && base ? Math.round((fin.overall - base.overall) * 100) : 0;
  main.innerHTML = `
    <header class="report-head">
      <div class="rh-main">
        <p class="kicker">Run report · <span class="mono">${esc(run.name)}</span></p>
        <h1>${esc(pretty(run.name))}</h1>
        <blockquote class="brief">${esc(run.brief)}</blockquote>
      </div>
      ${fin ? `<aside class="cert" aria-label="Result summary">
        <div class="cert-score"><span class="cert-v">${pct(fin.overall)}</span><span class="cert-l">final score<br><span class="mono">${fin.passed}/${fin.total} cases</span></span></div>
        <dl class="cert-dl">
          <dt>Held-out</dt><dd>${pct(fin.holdout)} <span class="hint" title="Cases the repair loop never saw, so it can’t overfit to them">?</span></dd>
          <dt>Baseline</dt><dd>${pct(base.overall)} <span class="${d > 0 ? "up" : d < 0 ? "down" : "muted-s"}">${d > 0 ? `+${d}` : d < 0 ? d : "±0"} pts</span></dd>
          <dt>Judge agreement</dt><dd>${pct(cal.agreement)} <span class="muted-s">of ${cal.n || 0} checks</span></dd>
          <dt>Cost</dt><dd>${Math.round((u.total_tokens || 0) / 1000)}k tokens · ${Math.max(1, Math.round((u.seconds || 0) / 60))} min</dd>
        </dl>
      </aside>` : ""}
    </header>
    <nav class="tabs" aria-label="Run sections">${TABS.map(([k, l]) => `<a href="#/run/${run.name}/${k}" ${k === tab ? 'aria-current="page"' : ""}>${l}${counts[k] != null ? `<span class="ct">${counts[k]}</span>` : ""}</a>`).join("")}</nav>
    <div id="tab"></div>`;
  const el = $("#tab", main);
  if (!fin && tab !== "report") { el.innerHTML = empty("No results yet", "This run hasn’t finished its exam."); return; }
  ({ overview, exam, repairs, agent, try: tryIt, report })[tab](el, run, fin);
}

/* --------------------------------------------------------- overview */
function overview(el, run, fin) {
  const req = run.requirements || {}, agentDef = run.agent || {};
  const gaps = req.unsupported_topics || [];
  const reverted = run.iterations.filter((i) => i.kept === false).length;
  const stageNote = [
    `${docCount(run)} documents read`,
    `${(req.clarifications || []).length} questions · ${(req.assumptions || []).length} assumptions logged`,
    gaps.length ? `${gaps.length} topic${gaps.length > 1 ? "s" : ""} unsupported → refused` : "All requested topics supported",
    agentDef.tools?.length ? `Tools: ${agentDef.tools.map((t) => TOOL_LABEL[t]).join(", ")}` : "No tools needed",
    `${run.evals.length} cases · ${run.eval_stats?.dropped_roundtrip_failed ?? 0} rejected in verification`,
    `${run.iterations.length - 1} patches · ${reverted} reverted`,
    `${pct(fin.overall)} final · ${pct(fin.holdout)} held-out`,
  ];
  const fails = run.transcripts.filter((t) => !t.verdict.passed);
  const overfit = fin.dev != null && fin.holdout != null && fin.dev - fin.holdout > 0.15;
  el.innerHTML = `
    ${overfit ? `<div class="alert warn"><b>Possible overfitting.</b> Dev score ${pct(fin.dev)} is well above held-out ${pct(fin.holdout)} — some repairs may fit the exam rather than the domain.</div>` : ""}
    <ol class="stages">${STAGES.map((s, i) => `<li class="${i === 2 && gaps.length ? "flag" : ""}"><span class="st-n">${i + 1}</span><span class="st-t">${s}</span><span class="st-d">${esc(stageNote[i])}</span></li>`).join("")}</ol>

    <div class="cols">
      <section>
        <h2 class="h-sec">Can the documents support the brief?</h2>
        <table class="tbl compact"><thead><tr><th>Requested topic</th><th>Evidence</th><th class="r">Verdict</th></tr></thead><tbody>
        ${(req.groundability || []).map((v) => `<tr class="${v.status === "unsupported" ? "row-flag" : ""}"><td class="strong">${esc(v.topic)}</td>
          <td class="ev-cell">${v.evidence ? `“${esc(clip(v.evidence, 120))}” <span class="mono muted-s">${esc(v.evidence_source)}</span>` : esc(guardReason(v))}</td>
          <td class="r">${v.status === "supported" ? stamp("Supported", "pass") : v.status === "partial" ? stamp("Partial", "warn") : stamp("Gap · refuse", "fail")}</td></tr>`).join("")}
        </tbody></table>
      </section>
      <section>
        <h2 class="h-sec">Tool selection</h2>
        <p class="note">A tool is attached only when the model asks for it <em>and</em> the brief contains evidence it’s needed.</p>
        <table class="tbl compact"><tbody>
        ${Object.entries(agentDef.tool_rationale || {}).map(([k, v]) => {
          const on = (agentDef.tools || []).includes(k), rej = v.startsWith("REJECTED");
          return `<tr><td class="strong">${esc(TOOL_LABEL[k] || k)}</td><td>${toolWhy(v)}</td><td class="r">${on ? stamp("Attached", "pass") : rej ? stamp("Rejected", "fail") : stamp("Not needed", "quiet")}</td></tr>`;
        }).join("")}</tbody></table>
      </section>
    </div>

    <div class="cols">
      <section>
        <h2 class="h-sec">Results by question type</h2>
        <div class="bars">${Object.entries(fin.by_type).map(([t, v]) => `
          <div class="bar-row"><span>${TYPE_LABEL[t] || t}</span><span class="bar" role="img" aria-label="${v.pass} of ${v.total}"><i style="width:${v.rate * 100}%" class="${v.rate >= 0.8 ? "ok" : v.rate >= 0.6 ? "mid" : "bad"}"></i></span><span class="mono">${v.pass}/${v.total}</span></div>`).join("")}</div>
      </section>
      <section>
        <h2 class="h-sec">What still fails</h2>
        ${fails.length ? `<ul class="fail-list">${fails.map((t) => `<li><button class="linklike" data-case="${t.case}"><span class="mono">${t.case}</span> ${esc(t.question)}</button>
          <span class="fl-why">${stamp(CAT_LABEL[t.verdict.category] || "Failed", "fail")} ${esc(t.verdict.reason)}</span></li>`).join("")}</ul>`
          : `<p class="note">No failing cases in the final run. On a self-generated exam that is weak evidence, not proof — the full report explains why.</p>`}
      </section>
    </div>

    ${(req.assumptions || []).length ? `<section><h2 class="h-sec">Assumptions made without the requester</h2>
      <dl class="qa">${req.assumptions.map((a) => { const [q, ans] = a.split(" -> "); return `<dt>${esc(q)}</dt><dd>${esc(ans || "")}</dd>`; }).join("")}</dl></section>` : ""}`;
  el.querySelectorAll("[data-case]").forEach((b) => b.addEventListener("click", () => openCase(run, b.dataset.case)));
}
const clip = (s, n) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
function docCount(run) { const s = new Set(); run.evals.forEach((e) => (e.expected_sources || []).forEach((x) => s.add(x))); return s.size || "—"; }
function guardReason(v) {
  const r = (v.reason || "").replace(/\s*[[(]?(evidence quote NOT found in docs - ignored|the checker's supporting quote[^)]*)[\])]?/i, "").trim();
  const miss = r.match(/documents never mention: ([^.]+)\./);
  if (miss) return `The documents never mention “${miss[1]}”.`;
  if (v.status === "supported") return `Relevant passages found (relevance ${v.relevance.toFixed(2)}).`;
  if (v.status === "partial") return `Related text exists, but no passage clearly covers it.`;
  return r.length > 12 ? r : "No passage addresses this.";
}
function toolWhy(v) {
  const ev = (v.match(/mention: ([^;)]+?)(?: \+ CSV present in documents)?(?:\)|;|$)/) || [])[1];
  if (v.startsWith("REJECTED")) return `<span class="muted-s">Requested by the model; nothing in the brief needs it.</span>`;
  if (v.startsWith("not attached - no evidence")) return `<span class="muted-s">Nothing in the brief calls for it.</span>`;
  if (v.startsWith("not attached")) return `<span class="muted-s">Weak evidence${ev ? ` (“${esc(ev)}”)` : ""}; not requested.</span>`;
  return `Brief mentions <em>${esc(ev || "it")}</em>${/CSV present/.test(v) ? "; a CSV is in the folder" : ""}.`;
}

/* ------------------------------------------------------------- exam */
function exam(el, run) {
  const tmap = Object.fromEntries(run.transcripts.map((t) => [t.case, t]));
  const ui = (exam.ui ||= {});
  const f = (ui[run.name] ||= { q: "", result: "all", type: "all", split: "all", sort: { key: "id", dir: "asc" } });
  const getters = { id: (c) => c.id, type: (c) => TYPE_LABEL[c.type], result: (c) => (tmap[c.id]?.verdict?.passed ? 1 : 0) };
  const draw = () => {
    let rows = run.evals.filter((c) => {
      const v = tmap[c.id]?.verdict;
      return (f.type === "all" || c.type === f.type) && (f.split === "all" || c.split === f.split) &&
        (f.result === "all" || (f.result === "pass") === !!v?.passed) &&
        (!f.q || `${c.id} ${c.question} ${(c.key_facts || []).join(" ")}`.toLowerCase().includes(f.q.toLowerCase()));
    });
    rows = sortRows(rows, f.sort, getters);
    const sel = (k, opts, label) => `<label class="field select"><span>${label}</span><select data-k="${k}">${opts.map(([v, l]) => `<option value="${v}"${f[k] === v ? " selected" : ""}>${l}</option>`).join("")}</select></label>`;
    el.innerHTML = `
      <p class="note lead-note">Written by the factory from the documents — none by hand. Each case’s expected facts were reproduced by an independent model before it was accepted; held-out cases are never shown to the repair loop. <a href="#" data-prov>How cases were filtered</a></p>
      <div class="toolbar">
        <label class="field search">${icon("search")}<span class="sr-only">Search the exam</span><input type="search" data-k="q" value="${esc(f.q)}" placeholder="Search questions and expected facts"></label>
        ${sel("result", [["all", "Any"], ["pass", "Passed"], ["fail", "Failed"]], "Result")}
        ${sel("type", [["all", "Any"], ...Object.entries(TYPE_LABEL)], "Type")}
        ${sel("split", [["all", "Both"], ["dev", "Dev"], ["holdout", "Held-out"]], "Split")}
        <span class="count">${rows.length} of ${run.evals.length}</span>
      </div>
      ${rows.length ? `<div class="table-scroll"><table class="tbl exam"><thead><tr>${sortHeader("id", "Case", f.sort)}<th>Question</th>${sortHeader("type", "Type", f.sort)}${sortHeader("result", "Result", f.sort, "r")}</tr></thead><tbody>
        ${rows.map((c) => { const v = tmap[c.id]?.verdict; return `<tr tabindex="0" data-id="${c.id}"><td class="mono">${c.id}</td>
          <td>${esc(c.question)}${c.split === "holdout" ? ` <span class="tag">held-out</span>` : ""}</td><td class="nowrap">${TYPE_LABEL[c.type]}</td>
          <td class="r">${v?.passed ? stamp("Pass", "pass") : stamp(CAT_LABEL[v?.category] || "Fail", "fail")}</td></tr>`; }).join("")}
      </tbody></table></div>` : empty("No cases match these filters", "", `<button class="btn" data-reset>Reset filters</button>`)}`;
    el.querySelectorAll("[data-k]").forEach((x) => x.addEventListener(x.tagName === "SELECT" ? "change" : "input", () => {
      f[x.dataset.k] = x.value; const pos = x.selectionStart; draw();
      const again = el.querySelector(`[data-k="${x.dataset.k}"]`); again.focus(); if (pos != null && again.setSelectionRange) again.setSelectionRange(pos, pos);
    }));
    el.querySelector("[data-reset]")?.addEventListener("click", () => { Object.assign(f, { q: "", result: "all", type: "all", split: "all" }); draw(); });
    el.querySelector("[data-prov]").addEventListener("click", (e) => { e.preventDefault(); provenance(run); });
    bindSort(el, f.sort, draw);
    el.querySelectorAll("tr[data-id]").forEach((tr) => {
      tr.addEventListener("click", () => openCase(run, tr.dataset.id));
      tr.addEventListener("keydown", (e) => { if (e.key === "Enter") openCase(run, tr.dataset.id); });
    });
  };
  draw();
  if (exam.pending) { const id = exam.pending; exam.pending = null; openCase(run, id); }
}
export function queueCase(id) { exam.pending = id; }

function provenance(run) {
  const s = run.eval_stats || {};
  const rows = [["Generation attempts", s.generated], ["Key fact not found in its source", s.dropped_unverifiable_facts], ["Independent model couldn’t reproduce the answer", s.dropped_roundtrip_failed],
    ["Answer not unique in the corpus", s.dropped_not_unique_in_corpus], ["“Out of scope” but the documents answer it", s.dropped_oos_actually_answerable],
    ["Duplicate question", s.dropped_duplicate], ["Garbled rewrite", s.dropped_garbled], ["Accepted", s.final]].filter(([, v]) => v != null);
  openDrawer(`<p class="kicker">Exam provenance</p><h2 class="drawer-h">How ${esc(pretty(run.name))}’s exam was filtered</h2>
    <p class="note">The generator proposes; the filters dispose. Every rejected case is a place the pipeline caught itself producing a bad test.</p>
    <table class="tbl compact"><tbody>${rows.map(([k, v]) => `<tr><td>${k}</td><td class="num mono">${v}</td></tr>`).join("")}</tbody></table>`, "Exam provenance");
}

export function openCase(run, id) {
  const c = run.evals.find((x) => x.id === id); if (!c) return;
  const t = run.transcripts.find((x) => x.case === id) || {}, v = t.verdict || {}, ch = v.checks || {};
  openDrawer(`
    <p class="kicker mono">${c.id} · ${TYPE_LABEL[c.type]} · ${c.split === "holdout" ? "held-out" : "dev"}</p>
    <h2 class="drawer-h">${esc(c.question)}</h2>
    <p class="stamps">${v.passed ? stamp("Pass", "pass") : stamp(CAT_LABEL[v.category] || "Fail", "fail")}
      ${c.should_refuse ? stamp("Must refuse", "quiet") : ""}${ch.coverage != null ? stamp(`Fact coverage ${pct(ch.coverage)}`, "quiet") : ""}
      ${(ch.unsupported_numbers || []).length ? stamp(`Invented figures: ${ch.unsupported_numbers.join(", ")}`, "fail") : ""}</p>
    <h3 class="h-sub">Agent’s answer</h3>
    <blockquote class="answer">${esc(t.answer || "—")}</blockquote>
    <p class="muted-s">${(t.citations || []).length ? `Cited ${t.citations.map((x) => `<span class="mono">${esc(x)}</span>`).join(", ")}` : "No citations"}${t.gate ? ` · abstained: ${esc(t.gate)}` : ""}</p>
    ${(t.tool_calls || []).length ? `<ol class="trace">${t.tool_calls.map((x) => `<li><b>${esc(TOOL_LABEL[x.tool] || x.tool)}</b> <code>${esc(JSON.stringify(x.args))}</code> → ${esc(String(x.result).slice(0, 140))}</li>`).join("")}</ol>` : ""}
    <h3 class="h-sub">Judge’s verdict</h3>
    <p>${esc(v.reason || "")}</p>
    ${(v.facts || []).length ? `<table class="tbl compact"><thead><tr><th>Expected fact</th><th>Decided by</th><th class="r">Stated?</th></tr></thead><tbody>
      ${v.facts.map((f) => `<tr><td>${esc(f.fact)}</td><td class="mono muted-s">${esc(f.method)}</td><td class="r">${f.stated ? stamp("Yes", "pass") : stamp("No", "fail")}</td></tr>`).join("")}</tbody></table>` : ""}
    ${c.expected_sources.length ? `<h3 class="h-sub">Expected source</h3><p class="mono">${c.expected_sources.map(esc).join("<br>")}</p>` : ""}
    <h3 class="h-sub">What retrieval surfaced</h3>
    <div class="bars">${(t.retrieved || []).map((r) => `<div class="bar-row"><span class="mono sm">${esc(r.id)}</span><span class="bar"><i style="width:${Math.min(100, r.relevance * 100)}%" class="${c.expected_sources.includes(r.doc) ? "sea" : "dim"}"></i></span><span class="mono">${r.relevance.toFixed(2)}</span></div>`).join("")}</div>
    <p class="muted-s">Teal bars come from the expected document.</p>`, `Case ${c.id}`);
}

/* ---------------------------------------------------------- repairs */
function repairs(el, run) {
  const its = run.iterations;
  el.innerHTML = `
    <div class="cols wide-left">
      <section>${iterationChart(its)}</section>
      <section class="aside-note"><h2 class="h-sec">How repairs are decided</h2>
        <p class="note">Each dev failure is classified as a retrieval miss, prompt defect, hallucination or wrong refusal. The dominant class gets one targeted patch — a prompt section, a retrieval setting, never a full rewrite — and the whole exam re-runs.</p>
        <p class="note">A patch is kept only if the <b>dev</b> score improves. Held-out cases never influence the decision, which is why the held-out line is an honest estimate.</p></section>
    </div>
    <h2 class="h-sec">Change log</h2>
    <ol class="log">${its.map((it, i) => i === 0 ? `
      <li><span class="log-n">0</span><div><p class="log-t">Baseline — the agent as first generated</p>
        <p class="muted-s">${it.summary.passed}/${it.summary.total} passed · failures: ${fmtFails(it.summary.failures)}</p></div></li>` : `
      <li class="${it.kept ? "" : "rev"}"><span class="log-n">${it.iteration}</span><div>
        <p class="log-t">${it.kept ? stamp("Kept", "pass") : stamp("Reverted", "fail")} ${stamp(CAT_LABEL[it.category] || it.category, "quiet")}
          <span class="mono">${pct(it.score_before.overall)} → ${pct(it.score_after.overall)}</span> <span class="muted-s">held-out ${pct(it.score_before.holdout)} → ${pct(it.score_after.holdout)}</span></p>
        <p>${esc(it.change)}</p>
        <p class="muted-s">Why: ${esc(it.why)}. Targeted ${it.targeted_cases.join(", ") || "—"}.
          ${it.fixed_cases.length ? `<span class="up">Fixed ${it.fixed_cases.join(", ")}.</span>` : "Fixed nothing."}
          ${it.newly_broken_cases.length ? ` <span class="down">Broke ${it.newly_broken_cases.join(", ")}.</span>` : ""}</p></div></li>`).join("")}</ol>
    <h2 class="h-sec">Shipped definition vs. first draft</h2>
    ${promptDiff(run)}`;
  bindChart(el, its);
}
const fmtFails = (f) => { const e = Object.entries(f).filter(([, n]) => n); return e.length ? e.map(([k, n]) => `${CAT_LABEL[k].toLowerCase()} ×${n}`).join(", ") : "none"; };
function promptDiff(run) {
  const a = run.agent_v0?.prompt_sections || {}, b = run.agent?.prompt_sections || {};
  const ra = run.agent_v0?.retrieval || {}, rb = run.agent?.retrieval || {};
  const out = [];
  for (const k of Object.keys(b)) {
    const al = (a[k] || "").split("\n"), bl = (b[k] || "").split("\n");
    const add = bl.filter((l) => !al.includes(l)), del = al.filter((l) => !bl.includes(l));
    if (add.length || del.length) out.push(`<div class="diff"><div class="diff-h">Prompt § ${k}</div>${del.map((l) => `<div class="del">− ${esc(l)}</div>`).join("")}${add.map((l) => `<div class="add">+ ${esc(l)}</div>`).join("")}</div>`);
  }
  const rch = Object.keys(rb).filter((k) => JSON.stringify(ra[k]) !== JSON.stringify(rb[k]));
  if (rch.length) out.push(`<div class="diff"><div class="diff-h">Retrieval</div>${rch.map((k) => `<div class="add">${k.replace(/_/g, " ")}: ${esc(ra[k])} → ${esc(rb[k])}</div>`).join("")}</div>`);
  if (run.agent?.output_contract?.max_words !== run.agent_v0?.output_contract?.max_words)
    out.push(`<div class="diff"><div class="diff-h">Output contract</div><div class="add">max words: ${run.agent_v0.output_contract.max_words} → ${run.agent.output_contract.max_words}</div></div>`);
  return out.join("") || `<p class="note">No patch was kept, so the shipped agent is the first draft. That is a legitimate outcome — every attempted change made the dev score worse or no better.</p>`;
}

/* ------------------------------------------------------------ agent */
function agent(el, run) {
  const a = run.agent;
  const promptText = Object.entries(a.prompt_sections).map(([k, v]) => `## ${k.toUpperCase()}\n${v}`).join("\n\n");
  const blob = URL.createObjectURL(new Blob([JSON.stringify(a, null, 2)], { type: "application/json" }));
  const kv = (o) => `<dl class="spec">${Object.entries(o).map(([k, v]) => `<dt>${k.replace(/_/g, " ")}</dt><dd>${esc(v)}</dd>`).join("")}</dl>`;
  el.innerHTML = `
    <div class="cols wide-left">
      <section>
        <div class="section-head"><h2 class="h-sec">System prompt</h2>
          <div class="btn-row"><button class="btn" data-copy>${icon("copy", "sm")}Copy</button><a class="btn" download="${run.name}_agent.json" href="${blob}">${icon("download", "sm")}agent.json</a></div></div>
        <div class="prompt-doc">${Object.entries(a.prompt_sections).map(([k, v]) => `<section><h4>§ ${esc(k)}</h4><pre>${esc(v)}</pre></section>`).join("")}</div>
      </section>
      <aside>
        <h2 class="h-sec">Retrieval</h2>${kv(a.retrieval)}
        <h2 class="h-sec">Output contract</h2>${kv(a.output_contract)}
        <h2 class="h-sec">Tools</h2><p>${a.tools.length ? a.tools.map((t) => `<span class="tag">${TOOL_LABEL[t] || t}</span>`).join(" ") : `<span class="muted-s">None — the documents answer everything in scope.</span>`}</p>
        <h2 class="h-sec">Version history</h2><ol class="versions">${a.changelog.map((c) => `<li class="${c.startsWith("(reverted") ? "muted-s" : ""}">${esc(c)}</li>`).join("")}</ol>
      </aside>
    </div>`;
  el.querySelector("[data-copy]").addEventListener("click", () => copyText(promptText));
}

/* ------------------------------------------------------- conversation */
function tryIt(el, run) {
  el.innerHTML = `<div class="cols wide-left"><section class="convo-frame" id="convo"></section>
    <aside class="aside-note"><h2 class="h-sec">What you’re talking to</h2>
      <p class="note">The agent this run shipped — its prompt, retrieval settings and tools from the Agent definition tab, loaded by the same generic runner the exam used.</p>
      <p class="note">Click a source on any answer to read the exact passage it came from.</p></aside></div>`;
  mountConversation($("#convo", el), run);
}

/* ----------------------------------------------------------- report */
function report(el, run) {
  el.innerHTML = `<article class="doc">${window.marked ? window.marked.parse(run.report_md || "No report.") : `<pre>${esc(run.report_md)}</pre>`}</article>`;
}
