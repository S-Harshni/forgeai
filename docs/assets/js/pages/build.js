/* Build a new agent (form with validation) and watch a build run (stages + live log). */
import { $, api, esc, pretty, icon, state, loadRuns, STATIC, STAGES, LIVE_URL, toast } from "../core.js";

const ACCEPT = [".pdf", ".txt", ".md", ".csv", ".docx", ".json"];
const MAX_FILES = 12, MAX_MB = 8;

export function renderNew(main) {
  if (STATIC) {
    main.innerHTML = `
      <header class="page-head"><p class="kicker">Build an agent</p><h1>Builds run where the models are</h1>
        <p class="dek">This copy of the site is static, so it can show recorded runs but can’t build. Use the live app, or run ForgeAI on your own machine.</p></header>
      <div class="cols"><section><a class="btn primary lg" href="${LIVE_URL}/#/new" target="_blank" rel="noopener">Build on the live app ${icon("ext")}</a></section>
      <section><h2 class="h-sec">Run it locally</h2><pre class="codeblock">git clone https://github.com/S-Harshni/forgeai && cd forgeai
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
ollama pull qwen2.5:3b && ollama pull llama3.2:3b
.venv/bin/python server.py   # http://localhost:8765</pre></section></div>`;
    return;
  }
  const form = (renderNew.form ||= { brief: "", name: "", iters: 3, files: [] });
  main.innerHTML = `
    <header class="page-head"><p class="kicker">New run</p><h1>Brief the factory</h1>
      <p class="dek">Write the brief the way you’d brief a colleague. ForgeAI asks itself the clarifying questions, logs every assumption, and refuses anything the documents can’t support.</p></header>
    <div class="cols wide-left">
      <form id="nf" class="form" novalidate>
        <div class="fgroup" data-f="brief">
          <label for="brief">Brief <span class="req">required</span></label>
          <textarea id="brief" rows="6" maxlength="4000" aria-describedby="brief-help brief-err" placeholder="An assistant for our vessel crews that answers questions about the safety management manual — drills, permits to work, incident reporting. Short answers that cite the section. It must not give medical advice.">${esc(form.brief)}</textarea>
          <p class="help" id="brief-help"><span id="brief-count">0</span> / 4000 · Say who it’s for, what it must answer, and anything it must never do.</p>
          <p class="err" id="brief-err"></p>
        </div>
        <div class="fgroup" data-f="files">
          <span class="label" id="files-l">Documents <span class="req">required</span></span>
          <div class="drop" id="drop" tabindex="0" role="button" aria-labelledby="files-l" aria-describedby="files-help files-err">
            ${icon("upload")}<span><b>Drop files here</b> or press to choose</span>
            <input type="file" id="fi" multiple accept="${ACCEPT.join(",")}" hidden>
          </div>
          <p class="help" id="files-help">PDF, Word, text, Markdown, CSV or JSON · up to ${MAX_FILES} files, ${MAX_MB} MB each.</p>
          <ul class="file-list" id="file-list"></ul>
          <p class="err" id="files-err"></p>
        </div>
        <div class="form-row">
          <div class="fgroup" data-f="name">
            <label for="nm">Run name</label>
            <input id="nm" type="text" value="${esc(form.name)}" placeholder="hr_assistant" aria-describedby="nm-help nm-err">
            <p class="help" id="nm-help">Letters, numbers, dashes and underscores. Becomes the folder under <span class="mono">runs/</span>.</p>
            <p class="err" id="nm-err"></p>
          </div>
          <div class="fgroup">
            <label for="it">Repair iterations</label>
            <select id="it">${[0, 1, 2, 3].map((n) => `<option value="${n}"${+form.iters === n ? " selected" : ""}>${n}${n === 3 ? " (maximum)" : n === 0 ? " (exam only)" : ""}</option>`).join("")}</select>
            <p class="help">Each iteration re-runs the whole exam.</p>
          </div>
        </div>
        <div class="form-foot"><button class="btn primary lg" type="submit" id="go">Build and test ${icon("arrow")}</button><p class="err" id="submit-err" role="alert"></p></div>
      </form>
      <aside class="aside-note"><h2 class="h-sec">What happens next</h2>
        <ol class="mini-steps">${STAGES.map((s) => `<li>${s}</li>`).join("")}</ol>
        <p class="note">Expect 4–12 minutes. You can leave the page — the build continues and appears in the agent index when it’s done.</p>
        <p class="note">No documents handy? <a href="#/" data-samples>Run a bundled sample</a>.</p></aside>
    </div>`;

  const brief = $("#brief"), fi = $("#fi"), drop = $("#drop"), nm = $("#nm");
  const setErr = (f, m) => { const g = main.querySelector(`[data-f="${f}"]`); g.classList.toggle("invalid", !!m); $(`#${f === "name" ? "nm" : f}-err`).textContent = m || ""; };
  const count = () => { $("#brief-count").textContent = brief.value.length; };
  const paintFiles = () => {
    $("#file-list").innerHTML = form.files.map((f, i) => `<li>${icon("file", "sm")}<span class="fn">${esc(f.name)}</span><span class="fs">${(f.size / 1024).toFixed(0)} KB</span>
      <button type="button" class="icon-btn" data-rm="${i}" aria-label="Remove ${esc(f.name)}">${icon("close", "sm")}</button></li>`).join("");
  };
  const addFiles = (list) => {
    const bad = [];
    for (const f of list) {
      const ext = f.name.slice(f.name.lastIndexOf(".")).toLowerCase();
      if (!ACCEPT.includes(ext)) bad.push(`${f.name}: unsupported type`);
      else if (f.size > MAX_MB * 1024 * 1024) bad.push(`${f.name}: larger than ${MAX_MB} MB`);
      else if (form.files.some((x) => x.name === f.name)) continue;
      else if (form.files.length >= MAX_FILES) bad.push(`${f.name}: limit of ${MAX_FILES} files`);
      else form.files.push(f);
    }
    paintFiles(); setErr("files", bad.join(" · "));
  };
  const validate = () => {
    let ok = true;
    if (brief.value.trim().length < 30) { setErr("brief", "Write at least a sentence or two (30+ characters) so the factory knows the scope."); ok = false; } else setErr("brief");
    if (!form.files.length) { setErr("files", "Add at least one document for the agent to answer from."); ok = false; }
    if (nm.value && !/^[A-Za-z0-9_\- ]+$/.test(nm.value)) { setErr("name", "Use only letters, numbers, spaces, dashes and underscores."); ok = false; } else setErr("name");
    return ok;
  };

  brief.addEventListener("input", () => { form.brief = brief.value; count(); if (brief.value.trim().length >= 30) setErr("brief"); });
  nm.addEventListener("input", () => { form.name = nm.value; });
  $("#it").addEventListener("change", (e) => { form.iters = e.target.value; });
  drop.addEventListener("click", () => fi.click());
  drop.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fi.click(); } });
  fi.addEventListener("change", () => { addFiles(fi.files); fi.value = ""; });
  ["dragover", "dragenter"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove("over")));
  drop.addEventListener("drop", (e) => { e.preventDefault(); addFiles(e.dataTransfer.files); });
  $("#file-list").addEventListener("click", (e) => { const b = e.target.closest("[data-rm]"); if (b) { form.files.splice(+b.dataset.rm, 1); paintFiles(); } });
  main.querySelector("[data-samples]").addEventListener("click", (e) => { e.preventDefault(); location.hash = "#/"; setTimeout(() => document.getElementById("samples")?.scrollIntoView({ behavior: "smooth" }), 300); });
  $("#nf").addEventListener("submit", async (e) => {
    e.preventDefault(); $("#submit-err").textContent = "";
    if (!validate()) { main.querySelector(".invalid textarea, .invalid .drop, .invalid input")?.focus(); return; }
    const go = $("#go"); go.disabled = true; go.innerHTML = `<span class="spinner sm"></span>Uploading`;
    const fd = new FormData();
    fd.append("brief", brief.value.trim()); fd.append("name", nm.value.trim() || "agent"); fd.append("max_iters", form.iters);
    form.files.forEach((f) => fd.append("files", f));
    try {
      const r = await api("/api/forge", { method: "POST", body: fd });
      renderNew.form = null;
      location.hash = `#/build/${r.name}`;
    } catch (err) { go.disabled = false; go.innerHTML = `Build and test ${icon("arrow")}`; $("#submit-err").textContent = err.message; }
  });
  count(); paintFiles();
}

export function renderBuild(main, name) {
  main.innerHTML = `
    <header class="page-head"><p class="kicker">Building · <span class="mono">${esc(name)}</span></p><h1>${esc(pretty(name))}</h1>
      <p class="dek" id="bstat" role="status">Connecting to the build…</p></header>
    <div class="build">
      <ol class="build-steps" id="steps">${STAGES.map((s, i) => `<li><span class="bs-n">${i + 1}</span>${s}</li>`).join("")}</ol>
      <div class="log-panel"><div class="log-head"><span>Factory log</span><label class="follow"><input type="checkbox" id="follow" checked> Follow</label></div>
        <pre class="log-body" id="logbody" tabindex="0" aria-label="Factory log"></pre></div>
    </div>`;
  let lastLen = -1;
  const tick = async () => {
    let j;
    try { j = await api(`/api/jobs/${name}`); }
    catch { $("#bstat").textContent = "Lost contact with the server — retrying…"; return; }
    $("#steps").querySelectorAll("li").forEach((li, i) => {
      const n = i + 1;
      li.className = j.done || n < j.stage ? "done" : n === j.stage && !j.error ? "on" : "";
      li.querySelector(".bs-n").innerHTML = li.className === "done" ? icon("check", "sm") : n;
    });
    if (j.log.length !== lastLen) {
      lastLen = j.log.length;
      $("#logbody").innerHTML = j.log.map((l) => {
        const c = /^\[\d\/7\]/.test(l) ? "h" : /PASS|KEPT|\bOK\b/.test(l) ? "ok" : /FAIL|GAP|REVERTED|WARNING/.test(l) ? "bad" : /^\s{4}/.test(l) ? "dim" : "";
        return `<span class="${c}">${esc(l)}</span>`;
      }).join("\n") || `<span class="dim">Waiting for the first log line…</span>`;
      if ($("#follow").checked) $("#logbody").scrollTop = $("#logbody").scrollHeight;
    }
    const t = j.elapsed != null ? `${Math.floor(j.elapsed / 60)} min ${String(j.elapsed % 60).padStart(2, "0")} s` : "";
    if (j.error) {
      $("#bstat").innerHTML = `<span class="down">The build failed.</span> <span class="mono">${esc(j.error.split("\n").filter(Boolean).slice(-2).join(" "))}</span>`;
      clearInterval(state.poll);
    } else if (j.done) {
      $("#bstat").textContent = "Done — opening the run report.";
      clearInterval(state.poll); delete state.cache[name]; await loadRuns();
      toast("Build finished", "pass");
      setTimeout(() => { if (location.hash.startsWith(`#/build/${name}`)) location.hash = `#/run/${name}`; }, 900);
    } else if (!j.running && !j.stage) {
      $("#bstat").textContent = "No build with this name is running on the server.";
      clearInterval(state.poll);
    } else $("#bstat").textContent = `Running · ${t} · stage ${j.stage || 1} of 7 — you can leave this page; the build continues.`;
  };
  tick(); state.poll = setInterval(tick, 1500);
}
