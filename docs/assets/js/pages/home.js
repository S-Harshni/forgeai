/* Home: what it is, a live agent to question, the ledger, how a run works, sample builds. */
import { $, api, esc, pct, pretty, icon, getRun, completeRuns, STATIC, LIVE_URL, errorBox, TOOL_LABEL } from "../core.js";
import { mountConversation } from "../conversation.js";
import { ledger } from "./agents.js";

const PREFERRED = ["ship_spares", "hr_policy", "selftest_it_helpdesk"];

const PROCESS = [
  ["Intake", "Reads the brief and the folder, asks at most five clarifying questions, writes the requirements."],
  ["Groundability", "Checks every requested topic against the documents. Unsupported topics are refused, not improvised."],
  ["Agent", "Writes the prompt, retrieval settings and output contract; attaches only tools the brief justifies."],
  ["Exam", "Generates 20+ questions from the documents. A second model must reproduce each answer before it counts."],
  ["Judge", "Deterministic checks first, then a different-family model on single facts — calibrated on known answers."],
  ["Repair", "Classifies each failure, applies one targeted patch, re-runs. Patches that don’t help are reverted."],
  ["Report", "Final and held-out scores, what still fails and why, and the full change log."],
];

export async function renderHome(main) {
  const done = completeRuns();
  const rank = (n) => { const i = PREFERRED.indexOf(n); return i < 0 ? 99 : i; };
  const agents = [...done].sort((a, b) => rank(a.name) - rank(b.name));
  const cur = (renderHome.agent && agents.some((a) => a.name === renderHome.agent)) ? renderHome.agent : agents[0]?.name;

  main.innerHTML = `
    <section class="masthead">
      <div class="mh-copy">
        <p class="kicker">Agent factory · open models</p>
        <h1 class="display">Give it a brief and a folder. Get back a tested agent — and the truth about it.</h1>
        <p class="dek">ForgeAI turns one paragraph and a set of documents into a working assistant, writes an exam for it from those documents, grades it with a second model, repairs what fails, and reports what still doesn’t work.</p>
        <div class="actions">
          <a class="btn primary lg" href="#/new">Build an agent ${icon("arrow")}</a>
          <a class="btn ghost lg" href="#/review">Reviewer guide</a>
        </div>
      </div>
      <div class="mh-console">
        <div class="console-card">
          <div class="cc-head">
            <span class="cc-title">Question an agent it built</span>
            <div class="seg" role="tablist" aria-label="Choose an agent">${agents.map((a) => `
              <button role="tab" aria-selected="${a.name === cur}" data-a="${a.name}">${esc(pretty(a.name))}</button>`).join("")}</div>
          </div>
          <div class="cc-sub" id="cc-sub"></div>
          <div id="cc-body"></div>
        </div>
      </div>
    </section>

    <section class="band-section">
      <div class="section-head"><h2>Agents produced so far</h2><a class="link" href="#/agents">Full index ${icon("arrow", "sm")}</a></div>
      <div id="home-ledger"></div>
    </section>

    <section class="band-section process-section">
      <div class="section-head"><h2>What happens in a run</h2><span class="muted-s">Unattended, about 4–12 minutes on a laptop</span></div>
      <ol class="process">${PROCESS.map(([t, d], i) => `<li><span class="p-n">${String(i + 1).padStart(2, "0")}</span><span class="p-t">${t}</span><span class="p-d">${d}</span></li>`).join("")}</ol>
    </section>

    <section class="band-section split" id="samples">
      <div>
        <h2>No documents handy?</h2>
        <p class="dek sm">Run the factory on one of the bundled briefs and watch every stage live. Nothing to upload; each build takes about five minutes${STATIC ? " and runs on the live app" : ""}.</p>
      </div>
      <div class="sample-list" id="sample-list">${"<div class='sample-row ghost'></div>".repeat(3)}</div>
    </section>`;

  ledger($("#home-ledger", main), { controls: false });
  main.querySelector(".mh-console .seg").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-a]"); if (!b) return;
    renderHome.agent = b.dataset.a;
    main.querySelectorAll(".mh-console .seg button").forEach((x) => x.setAttribute("aria-selected", x === b));
    mountAgent(b.dataset.a);
  });
  if (cur) mountAgent(cur); else $("#cc-body").innerHTML = `<p class="muted-s pad">No agents have been built yet.</p>`;
  initSamples();

  async function mountAgent(name) {
    const body = $("#cc-body"), sub = $("#cc-sub");
    if (!body) return;
    body.innerHTML = `<div class="loading"><span class="spinner"></span>Loading agent…</div>`;
    try {
      const run = await getRun(name), meta = done.find((r) => r.name === name);
      sub.innerHTML = `<span>${meta.tools.length ? `Tools: ${meta.tools.map((t) => esc(TOOL_LABEL[t] || t)).join(", ")}` : "Answers from documents only"}</span>
        <span>Final ${pct(meta.score)} · held-out ${pct(meta.holdout)}</span><a href="#/run/${name}">Run report ${icon("arrow", "sm")}</a>`;
      mountConversation(body, run, { compact: true });
    } catch (e) { body.innerHTML = errorBox(e.message); }
  }
}

async function initSamples() {
  const box = $("#sample-list"); if (!box) return;
  let list;
  try { list = await api("/api/samples"); } catch { box.innerHTML = errorBox("Couldn’t load the sample briefs."); return; }
  box.innerHTML = list.map((s) => `
    <div class="sample-row">
      <div class="s-main"><span class="s-t">${esc(s.title)}</span><span class="s-tag">${esc(s.tagline)}</span>
        <details><summary>Brief and documents</summary><p class="s-brief">${esc(s.brief)}</p>
          <p class="s-docs">${s.docs.map((d) => `<span class="file">${icon("file", "sm")}${esc(d)}</span>`).join("")}</p></details></div>
      ${STATIC ? `<a class="btn" href="${LIVE_URL}/#samples" target="_blank" rel="noopener">Build on live app ${icon("ext", "sm")}</a>`
        : `<button class="btn" data-s="${s.id}">${icon("play", "sm")}Build it</button>`}
      <p class="s-msg" role="status" data-msg="${s.id}"></p>
    </div>`).join("");
  box.addEventListener("click", async (e) => {
    const b = e.target.closest("button[data-s]"); if (!b) return;
    const msg = box.querySelector(`[data-msg="${b.dataset.s}"]`);
    b.disabled = true; b.innerHTML = `<span class="spinner sm"></span>Starting`; msg.textContent = "";
    try {
      const r = await api("/api/forge/sample", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sample: b.dataset.s, max_iters: 1 }) });
      location.hash = `#/build/${r.name}`;
    } catch (err) {
      b.disabled = false; b.innerHTML = `${icon("play", "sm")}Build it`;
      msg.textContent = err.message;
    }
  });
}
