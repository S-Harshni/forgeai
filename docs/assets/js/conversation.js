/* A conversation with a produced agent. Used by the home console and the run page. */
import { $, api, esc, icon, state, STATIC, TOOL_LABEL, LIVE_URL } from "./core.js";

/** Pick suggestions that show range: a tool-backed answer, a plain grounded answer, a refusal. */
export function suggestionsFor(run, n = 3) {
  const ok = (run.transcripts || []).filter((t) => t.verdict?.passed);
  const usesTool = (t) => (t.tool_calls || []).some((c) => !String(c.result).startsWith("REJECTED"));
  const tool = ok.filter((t) => !t.refused && usesTool(t));
  const plain = ok.filter((t) => !t.refused && !usesTool(t));
  const refuse = ok.filter((t) => t.refused && !/cake|recipe/i.test(t.question));
  return [...tool.slice(0, 1), ...plain.slice(0, tool.length ? 1 : 2), ...refuse.slice(0, 1), ...plain.slice(2)]
    .slice(0, n).map((t) => t.question);
}

export function mountConversation(root, run, { compact = false } = {}) {
  const hist = (state.chats[run.name] ||= []);
  const sugg = suggestionsFor(run, compact ? 3 : 4);
  root.innerHTML = `
    <div class="convo ${compact ? "compact" : ""}">
      <div class="convo-log" aria-live="polite"></div>
      <div class="convo-sugg" role="group" aria-label="Suggested questions">
        <span class="convo-sugg-l">Try</span>
        ${sugg.map((q) => `<button type="button" class="sugg" data-q="${esc(q)}">${esc(q)}</button>`).join("")}
      </div>
      <form class="convo-in" novalidate>
        <label class="sr-only" for="q-${run.name}">Question for ${esc(run.agent?.name || "the agent")}</label>
        <textarea id="q-${run.name}" rows="1" maxlength="1000" placeholder="${STATIC ? "Pick a suggested question — or ask anything on the live app" : "Ask about anything in this agent’s documents"}"></textarea>
        <button class="btn primary" type="submit">Ask ${icon("arrow")}</button>
      </form>
      ${STATIC ? `<p class="convo-note">Recorded answers from the final exam run. <a href="${LIVE_URL}" target="_blank" rel="noopener">Ask anything on the live app ${icon("ext", "sm")}</a></p>` : ""}
    </div>`;
  const log = $(".convo-log", root), ta = $("textarea", root), btn = $("button[type=submit]", root), form = $("form", root);

  const paint = () => {
    log.innerHTML = hist.length ? hist.map(msg).join("") :
      `<div class="convo-empty"><p>Answers come only from this agent’s documents. Every claim carries its source; out-of-scope questions are declined.</p></div>`;
    log.scrollTop = log.scrollHeight;
    const last = hist[hist.length - 1];
    if (last?.r && !last.typed) typeOut($(".turn.bot:last-child .ans", log), last);
  };
  const send = async (text) => {
    text = (text || "").trim();
    if (!text) { ta.focus(); return; }
    hist.push({ role: "user", text }, { role: "bot", pending: true });
    ta.value = ""; autoSize(); btn.disabled = true; paint();
    try {
      const r = await api(`/api/runs/${run.name}/chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question: text }) });
      hist[hist.length - 1] = { role: "bot", r };
    } catch (e) { hist[hist.length - 1] = { role: "bot", error: e.message }; }
    btn.disabled = false;
    if (root.isConnected) { paint(); if (!compact) ta.focus(); }
  };
  const autoSize = () => { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 140) + "px"; };

  form.addEventListener("submit", (e) => { e.preventDefault(); send(ta.value); });
  ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(ta.value); } });
  ta.addEventListener("input", autoSize);
  root.addEventListener("click", (e) => {
    const s = e.target.closest(".sugg");
    if (s) return send(s.dataset.q);
    const src = e.target.closest(".src");
    if (src) {
      const box = src.closest(".turn").querySelector(".src-text");
      const same = box.dataset.id === src.dataset.id && !box.hidden;
      box.hidden = same; box.dataset.id = src.dataset.id;
      box.innerHTML = `<span class="src-id">${esc(src.dataset.id)}</span>${esc(src.dataset.text || "No excerpt text recorded.")}`;
      src.closest(".turn").querySelectorAll(".src").forEach((b) => b.setAttribute("aria-expanded", b === src && !same));
    }
  });
  paint();
}

function msg(m) {
  if (m.role === "user") return `<div class="turn user"><span class="who">You</span><p>${esc(m.text)}</p></div>`;
  if (m.pending) return `<div class="turn bot"><span class="who">Agent</span><p class="thinking"><span></span><span></span><span></span><span class="sr-only">Thinking</span></p></div>`;
  if (m.error) return `<div class="turn bot"><span class="who">Agent</span><p class="turn-err">${esc(m.error)}</p></div>`;
  const r = m.r;
  const tools = (r.tool_calls || []).filter((t) => !String(t.result).startsWith("REJECTED"));
  return `<div class="turn bot ${r.refused ? "declined" : ""}"><span class="who">Agent</span>
    <p class="ans" data-full="${esc(r.answer)}">${m.typed ? esc(r.answer) : ""}</p>
    <div class="turn-meta ${m.typed ? "in" : ""}">
      ${r.refused ? `<span class="stamp quiet">Declined</span>` : ""}
      ${(r.sources || []).map((s) => `<button type="button" class="src" aria-expanded="false" data-id="${esc(s.id)}" data-text="${esc(s.text)}">${icon("doc", "sm")}${esc(s.id)}</button>`).join("")}
      ${r.auto_cited ? `<span class="muted-s" title="The model gave no source ids; the runtime matched the answer to these passages">attributed</span>` : ""}
      <span class="lat">${r.replay ? "recorded" : `${(r.latency_ms / 1000).toFixed(1)} s`}</span>
    </div>
    ${tools.length ? `<ol class="trace">${tools.map((t) => `<li><b>${esc(TOOL_LABEL[t.tool] || t.tool)}</b> <code>${esc(JSON.stringify(t.args))}</code> → ${esc(String(t.result).slice(0, 120))}</li>`).join("")}</ol>` : ""}
    ${r.gate ? `<p class="trace-gate">Abstained before generation — ${esc(r.gate)}</p>` : ""}
    <div class="src-text" hidden></div></div>`;
}

function typeOut(el, m) {
  m.typed = true;
  if (!el) return;
  const full = m.r.answer, meta = el.parentElement.querySelector(".turn-meta");
  const finish = () => { el.textContent = full; meta.classList.add("in"); };
  // Reduced motion, or a background tab (where timers are throttled): show the whole answer at once.
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || document.hidden) return finish();
  let i = 0;
  const tick = () => {
    if (!el.isConnected) return;
    if (document.hidden) return finish();
    i = Math.min(full.length, i + 4);
    el.textContent = full.slice(0, i);
    if (i < full.length) setTimeout(tick, 14); else meta.classList.add("in");
  };
  tick();
}
