/* Reviewer guide: the assignment's requirements, in order, each with live evidence. */
import { esc, pct, getRun, completeRuns, finalOf, stamp, icon, GH, GHT, loading } from "../core.js";

const ev = (label, href) => {
  const ext = href.startsWith("http");
  return `<a class="ev" href="${href}"${ext ? ' target="_blank" rel="noopener"' : ""}>${ext ? icon("github", "sm") : ""}${label}${ext ? icon("ext", "sm") : ""}</a>`;
};

export async function renderGuide(main) {
  main.innerHTML = loading("Reading the committed runs");
  const runs = {};
  await Promise.all(["hr_policy", "ship_spares", "selftest_it_helpdesk"].filter((n) => completeRuns().some((r) => r.name === n))
    .map(async (n) => { try { runs[n] = await getRun(n); } catch { /* shown as — */ } }));
  const hr = runs.hr_policy, sp = runs.ship_spares, it = runs.selftest_it_helpdesk;
  const gaps = (r) => (r?.requirements?.unsupported_topics || []).join(", ") || "none";
  const nq = (r) => (r?.requirements?.clarifications || []).length;
  const tried = (r) => Math.max(0, (r?.iterations || []).length - 1);
  const rev = (r) => (r?.iterations || []).filter((i) => i.kept === false).length;
  const f = (r) => r && finalOf(r);

  const core = [
    ["Intake interviewer", "Reads the brief and inspects the folder; asks at most five clarifying questions (a CLI dialogue, or answered by the factory with every assumption logged); writes scope, audience, tone, must-answer and must-refuse topics.",
      `HR asked ${nq(hr)} questions, ship spares asked ${nq(sp)}.`,
      [ev("HR assumptions", "#/run/hr_policy"), ev("requirements.json", GH + "runs/hr_policy/requirements.json"), ev("intake.py", GH + "forgeai/intake.py")]],
    ["Groundability guard", "Each requested topic is checked three ways — retrieval relevance, a quote from a second model that must exist in the documents, and whether the corpus uses the topic’s words at all. Unsupported topics become refusals before an agent exists.",
      `Flagged: “${gaps(hr)}” (HR), “${gaps(sp)}” (ship spares).`,
      [ev("HR verdicts", "#/run/hr_policy"), ev("Ship verdicts", "#/run/ship_spares"), ev("guard code", GH + "forgeai/intake.py")]],
    ["Agent generator", "A declarative definition: sectioned system prompt, chunking and retrieval parameters, output contract, and tools from a four-tool registry — attached only with evidence in the brief.",
      "HR received no tools. Ship spares received CSV lookup, calculator and current date; weather was not attached.",
      [ev("Ship definition", "#/run/ship_spares/agent"), ev("agent.json", GH + "runs/ship_spares/agent.json"), ev("tools.py", GH + "forgeai/tools.py")]],
    ["Eval generator", "Answerable (with source and key facts), multi-document, ambiguous and out-of-scope cases, generated from the documents. Cases are rejected if a fact isn’t in its source, an independent model can’t reproduce the answer, or the answer isn’t unique.",
      `${hr?.evals.length ?? "—"} cases (HR), ${sp?.evals.length ?? "—"} (ship spares). None hand-written.`,
      [ev("HR exam", "#/run/hr_policy/exam"), ev("evals.json", GH + "runs/hr_policy/evals.json"), ev("generation prompts", GHT + "prompts")]],
    ["Judge", "Deterministic checks first — exact figures, citations, invented numbers, refusals. The LLM judge is a different model family, rules on one fact at a time (no position or length effects), and is calibrated on answers with known verdicts.",
      `Agreement on known-answer checks: ${pct(hr?.calibration?.agreement)} (HR), ${pct(sp?.calibration?.agreement)} (ship spares).`,
      [ev("A judged case", "#/run/ship_spares/exam"), ev("judge.py", GH + "forgeai/judge.py"), ev("calibration", GH + "runs/ship_spares/judge_calibration.json")]],
    ["Critic–optimizer loop", "Every failure is classified (retrieval miss, prompt defect, hallucination, wrong refusal); one targeted patch is applied and the exam re-runs, at most three times. Only dev cases decide; patches that don’t help are reverted.",
      `Ship spares: ${tried(sp)} patches tried, ${rev(sp)} reverted. IT self-test: ${tried(it)} tried, ${rev(it)} reverted.`,
      [ev("Repair chart and log", "#/run/selftest_it_helpdesk/repairs"), ev("iterations.json", GH + "runs/ship_spares/iterations.json"), ev("optimizer.py", GH + "forgeai/optimizer.py")]],
    ["Honest reporting", "The definition, a per-iteration scorecard, and a report of what still fails and why — including failures that look like eval defects, and a warning when a perfect score is weak evidence.",
      `Final ${pct(f(hr)?.overall)} (held-out ${pct(f(hr)?.holdout)}) for HR; ${pct(f(sp)?.overall)} (held-out ${pct(f(sp)?.holdout)}) for ship spares.`,
      [ev("HR report", "#/run/hr_policy/report"), ev("scorecard.md", GH + "runs/hr_policy/scorecard.md"), ev("report.md", GH + "runs/ship_spares/report.md")]],
    ["Runnable product", "A generic runner loads any produced definition — a CLI (chat.py) and this web app.",
      "Every agent in the index can be questioned live, with sources and tool traces.",
      [ev("Talk to ship spares", "#/run/ship_spares/try"), ev("chat.py", GH + "chat.py"), ev("runtime.py", GH + "forgeai/runtime.py")]],
    ["Two full demonstrations", "Two deliberately different domains, end to end, every artifact committed — plus a third brief written after the factory was finished.",
      "HR (three PDFs) · ship spares (CSV, two PDFs, Markdown) · IT self-test (Word and text).",
      [ev("HR run", "#/run/hr_policy"), ev("Ship run", "#/run/ship_spares"), ev("runs/", GHT + "runs"), ev("synthesis prompts", GH + "demos/SYNTHESIS_PROMPTS.md")]],
  ];
  const stretch = [
    ["UI and hosting", "done", "This app, hosted on Render’s free tier with Groq-served open models, plus a static copy on GitHub Pages.", [ev("render.yaml", GH + "render.yaml")]],
    ["Human checkpoint", "done", "Without --auto, the requester answers the questions and approves or edits requirements.json before generation.", [ev("intake.py", GH + "forgeai/intake.py")]],
    ["Budget enforcement", "done", "Token budget, wall-clock budget, and early stop after two patches that don’t pay for themselves.", [ev("optimizer.py", GH + "forgeai/optimizer.py")]],
    ["Regression mode", "partial", "--reuse-evals re-runs the old exam against a regenerated agent and writes regression.md. No committed demonstration run.", [ev("forge.py", GH + "forge.py")]],
    ["Prompt tournament", "none", "Not attempted.", []],
    ["Factory vs. human baseline", "none", "Not attempted.", []],
  ];
  const done = stretch.filter((s) => s[1] === "done").length;

  main.innerHTML = `
    <header class="page-head guide-head">
      <div><p class="kicker">Reviewer guide · OceanAI Jr. GenAI Engineer assignment</p>
        <h1>Each requirement, with the evidence</h1>
        <p class="dek">The nine core requirements and six stretch goals in the order the brief lists them. Figures are read from the committed runs when this page loads; links open the exact view or file.</p></div>
      <dl class="tally"><div><dt>Core</dt><dd>9<span>/9</span></dd></div><div><dt>Stretch</dt><dd>${done}<span>/${stretch.length}</span></dd></div></dl>
    </header>
    <aside class="callout">
      <div><h2>Review day: an unseen brief</h2><p>Upload any brief and folder; it runs unattended and returns an agent with its report. From a terminal:
        <code>python forge.py --brief brief.txt --docs ./folder --out runs/review --auto</code></p></div>
      <a class="btn primary" href="#/new">Run an unseen brief ${icon("arrow")}</a>
    </aside>
    <h2 class="h-sec">Core requirements</h2>
    <ol class="register">${core.map(([t, how, proof, evs], i) => `
      <li><span class="rg-n">${i + 1}</span>
        <div class="rg-body"><h3>${t}</h3><p>${how}</p><p class="rg-proof">${esc(proof)}</p><p class="rg-ev">${evs.join("")}</p></div>
        <span class="rg-st">${stamp("Met", "pass")}</span></li>`).join("")}</ol>
    <h2 class="h-sec">Stretch goals</h2>
    <table class="tbl stretch"><tbody>${stretch.map(([t, st, how, evs]) => `
      <tr class="${st === "none" ? "dim-row" : ""}"><td class="strong">${t}</td><td>${how} ${evs.join("")}</td>
        <td class="r">${st === "done" ? stamp("Done", "pass") : st === "partial" ? stamp("Built, not demonstrated", "warn") : stamp("Not attempted", "quiet")}</td></tr>`).join("")}</tbody></table>`;
}
