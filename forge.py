#!/usr/bin/env python3
"""ForgeAI - the agent that builds agents.

    python forge.py --brief brief.txt --docs ./docs --out runs/my_agent            # interactive intake
    python forge.py --brief brief.txt --docs ./docs --out runs/my_agent --auto     # fully unattended
    python forge.py --brief b.txt --docs ./docs --out runs/x --requirements req.json   # requester-approved requirements
    python forge.py --reeval runs/my_agent                                         # re-run the exam on an edited agent
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import time
import traceback
from pathlib import Path

from forgeai import llm
from forgeai.evalgen import generate_evals
from forgeai.generator import choose_retrieval, generate_agent
from forgeai.ingest import chunk_documents, load_folder
from forgeai.intake import groundability_guard, human_checkpoint, interview
from forgeai.judge import calibrate, summarize
from forgeai.llm import USAGE
from forgeai.models import AgentDefinition, EvalCase, Requirements
from forgeai.optimizer import optimize, run_evals
from forgeai.progress import Progress
from forgeai.report import report_md, scorecard_md
from forgeai.runtime import resolve_docs


def build_id(name: str, created: float) -> str:
    return f"FG-{time.strftime('%y%m%d', time.localtime(created))}-{hashlib.sha1(f'{name}{created}'.encode()).hexdigest()[:4].upper()}"


def check_models():
    have = llm.available_models()
    if llm.PROVIDER == "openai":
        if not llm.OPENAI_API_KEY:
            raise RuntimeError("No API key set for the model provider (GROQ_API_KEY or OPENAI_API_KEY).")
        if not have:
            raise RuntimeError(f"Could not list models at {llm.OPENAI_BASE_URL} — check the API key.")
        where, hint = llm.OPENAI_BASE_URL, "Set FORGE_GEN_MODEL / FORGE_JUDGE_MODEL."
    else:
        if not have:
            raise RuntimeError(f"Ollama is not reachable at {llm.OLLAMA_URL}. Start it with `ollama serve`.")
        where, hint = "Ollama", "Run: " + " && ".join(f"ollama pull {m}" for m in (llm.GEN_MODEL, llm.JUDGE_MODEL))
    missing = [m for m in (llm.GEN_MODEL, llm.JUDGE_MODEL) if m not in have]
    if missing:
        raise RuntimeError(f"Models not available from {where}: {missing}. {hint}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--brief", help="path to a text file with the brief, or the brief itself")
    ap.add_argument("--docs", help="folder of documents (pdf/txt/md/csv/docx/json)")
    ap.add_argument("--out", help="output folder for all artifacts")
    ap.add_argument("--auto", action="store_true", help="unattended: ForgeAI answers its own questions (logged as assumptions)")
    ap.add_argument("--requirements", help="requirements.json already reviewed and approved by the requester")
    ap.add_argument("--max-iters", type=int, default=3)
    ap.add_argument("--time-budget", type=float, default=0, help="seconds; stop optimising when exceeded")
    ap.add_argument("--reuse-evals", action="store_true", help="reuse evals.json in --out (regression mode)")
    ap.add_argument("--reeval", help="re-run the existing exam against the current agent.json in this run folder")
    args = ap.parse_args()
    if args.reeval:
        return reeval(Path(args.reeval))
    if not (args.brief and args.docs and args.out):
        ap.error("--brief, --docs and --out are required")

    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    log_f = open(out / "run.log", "w")

    def log(msg=""):
        print(msg, flush=True)
        log_f.write(str(msg) + "\n")
        log_f.flush()

    t0 = time.time()
    meta = {"name": out.name, "build_id": build_id(out.name, t0), "created_at": t0, "finished_at": None,
            "docs_dir": args.docs, "max_iters": args.max_iters, "provider": llm.PROVIDER,
            "generator": llm.GEN_MODEL, "judge": llm.JUDGE_MODEL,
            "mode": "approved" if args.requirements else "auto" if args.auto else "interactive", "pid": os.getpid()}
    prev_meta = json.loads((out / "meta.json").read_text()) if (out / "meta.json").exists() else {}
    if prev_meta.get("brief_file"):
        meta["brief_file"] = prev_meta["brief_file"]
    (out / "meta.json").write_text(json.dumps(meta, indent=2))
    prog = Progress(out / "progress.json")
    try:
        _build(args, out, log, prog, t0)
        meta["finished_at"] = time.time()
        meta["status"] = "done"
        prog.finish()
    except Exception as e:  # surface the failure to the UI; never pretend the build finished
        meta["status"] = "failed"
        meta["error"] = f"{type(e).__name__}: {e}"
        log(f"\nFAILED: {meta['error']}")
        log(traceback.format_exc())
        prog.fail(meta["error"])
        raise
    finally:
        (out / "meta.json").write_text(json.dumps(meta, indent=2))


def _build(args, out: Path, log, prog: Progress, t0: float):
    prog.start("brief", "reading the brief")
    brief_path = Path(args.brief)
    brief = brief_path.read_text().strip() if brief_path.exists() else args.brief.strip()
    if len(brief) < 20:
        raise ValueError("The brief is too short to build from (under 20 characters).")
    (out / "brief.txt").write_text(brief + "\n")
    check_models()
    log(f"ForgeAI | provider={llm.PROVIDER} generator={llm.GEN_MODEL} judge={llm.JUDGE_MODEL} | "
        f"mode={'approved requirements' if args.requirements else 'auto' if args.auto else 'interactive'}")
    log(f"BRIEF: {brief}\n")
    prog.done("brief", f"{len(brief.split())} words · models available")

    log("[1/7] Loading documents")
    prog.start("documents", "parsing files")
    docs = load_folder(args.docs)
    for d in docs:
        log(f"  - {d.name} ({d.kind}, {len(d.rows) if d.kind == 'table' else len(d.text.split())} "
            f"{'rows' if d.kind == 'table' else 'words'})")
    prog.done("documents", f"{len(docs)} file(s) parsed")

    if args.requirements:
        req = Requirements.model_validate_json(Path(args.requirements).read_text())
        log("\n[2/7] Requirements approved by the requester (web workbench)")
        prog.done("requirements", f"approved by requester · {len(req.must_answer_topics)} must-answer topics")
        log("\n[3/7] Groundability guard (re-checked against the documents)")
        prog.start("groundability", "re-checking approved topics against the documents")
        req = groundability_guard(req, docs, log)
        req.approved_by = "requester (web)"
    else:
        log("\n[2/7] Intake interview")
        prog.start("requirements", "drafting requirements and clarifying questions")
        interactive = not args.auto and sys.stdin.isatty()
        req = interview(brief, docs, interactive, log)
        prog.done("requirements", f"{len(req.clarifications)} question(s) · {len(req.assumptions)} logged assumption(s)")
        log("\n[3/7] Groundability guard")
        prog.start("groundability", "checking each requested topic against the documents")
        req = groundability_guard(req, docs, log)
        if interactive:
            req = human_checkpoint(req, out / "requirements.json", log)
    (out / "requirements.json").write_text(req.model_dump_json(indent=2))
    prog.done("groundability", f"{len(req.unsupported_topics)} unsupported topic(s) moved to refuse"
              if req.unsupported_topics else "all requested topics supported")

    prog.start("index", "chunking documents")
    rc = choose_retrieval(docs)
    chunks = chunk_documents(docs, rc.chunk_size, rc.overlap)
    prog.done("index", f"{len(chunks)} chunks · size {rc.chunk_size}, overlap {rc.overlap}")

    log("\n[4/7] Generating agent definition")
    prog.start("agent", "writing prompt, retrieval settings, tools and output contract")
    defn = generate_agent(req, brief, docs, args.docs, log)
    (out / "agent_v0.json").write_text(defn.model_dump_json(indent=2))
    prog.done("agent", f"tools: {', '.join(defn.tools) or 'none'}")

    log("\n[5/7] Generating eval set")
    prog.start("evalgen", "writing and verifying test cases from the documents")
    prev_verdicts = {}
    if args.reuse_evals and (out / "final_transcripts.json").exists():
        for t in json.loads((out / "final_transcripts.json").read_text()):
            prev_verdicts[t["case"]] = t["verdict"]["passed"]
    if args.reuse_evals and (out / "evals.json").exists():
        cases = [EvalCase.model_validate(c) for c in json.loads((out / "evals.json").read_text())["cases"]]
        evalstats = {"generated": "reused", "final": len(cases)}
        log(f"  regression mode: reusing {len(cases)} existing cases")
    else:
        cases, evalstats = generate_evals(req, docs, log)
        (out / "evals.json").write_text(json.dumps(
            {"stats": evalstats, "cases": [c.model_dump() for c in cases]}, indent=2))
    if not cases:
        raise RuntimeError("No evaluation case survived verification — the documents may be too short to test against.")
    prog.done("evalgen", f"{len(cases)} verified case(s)")

    log("\n[6/7] Judge calibration + critic-optimizer loop")
    calib = calibrate(cases)
    log(f"  judge calibration: {calib['agreement'] * 100:.0f}% agreement on {calib['n']} known-label checks")
    result = optimize(defn, cases, docs, max_iters=args.max_iters, log=log, time_budget_s=args.time_budget, progress=prog)
    best = result["best"]

    log("\n[7/7] Writing artifacts")
    prog.start("report", "writing scorecard and report")
    final = best["defn"]
    (out / "agent.json").write_text(final.model_dump_json(indent=2))
    (out / "iterations.json").write_text(json.dumps(result["iterations"], indent=2, default=str))
    (out / "final_transcripts.json").write_text(json.dumps(best["transcripts"], indent=2, default=str))
    (out / "judge_calibration.json").write_text(json.dumps(calib, indent=2))
    (out / "scorecard.md").write_text(scorecard_md(result["iterations"]))
    if prev_verdicts:
        now = {v.case_id: v for v in best["verdicts"]}
        broke = [cid for cid, ok in prev_verdicts.items() if ok and cid in now and not now[cid].passed]
        healed = [cid for cid, ok in prev_verdicts.items() if not ok and cid in now and now[cid].passed]
        qmap = {c.id: c.question for c in cases}
        lines = ["# Regression report (old eval set vs regenerated agent)", "",
                 f"- previously passing, now FAILING: {len(broke)}", f"- previously failing, now passing: {len(healed)}", ""]
        lines += [f"- **{cid}** broke: {qmap[cid]} -> {now[cid].category}: {now[cid].reason}" for cid in broke]
        (out / "regression.md").write_text("\n".join(lines) + "\n")
        log(f"  regression: {len(broke)} case(s) broke, {len(healed)} healed -> {out}/regression.md")
    elapsed = time.time() - t0
    usage = USAGE.to_dict()
    (out / "usage.json").write_text(json.dumps(usage, indent=2))
    (out / "report.md").write_text(report_md(req, final, cases, result, evalstats, calib, usage, elapsed))
    s = best["summary"]
    prog.done("report", f"final {s['passed']}/{s['total']}")
    holdout = "n/a" if s["holdout"] is None else f"{s['holdout'] * 100:.0f}%"
    log(f"\nDONE in {elapsed / 60:.1f} min. Final {s['passed']}/{s['total']} ({s['overall'] * 100:.0f}%), "
        f"holdout {holdout}.")
    log(f"Artifacts in {out}/  ->  chat with it:  python chat.py {out}/agent.json")


def reeval(out: Path):
    """Re-run the committed exam against the current (possibly hand-edited) agent.json. Writes reeval-<ts>.json."""
    stages = [("evaluate", "Running evaluations")]
    prog = Progress(out / "reeval_progress.json", stages)
    try:
        check_models()
        defn = AgentDefinition.model_validate_json((out / "agent.json").read_text())
        cases = [EvalCase.model_validate(c) for c in json.loads((out / "evals.json").read_text())["cases"]]
        docs = load_folder(resolve_docs(defn.docs_dir))
        prog.start("evaluate", f"case 0/{len(cases)}")
        verdicts, transcripts = run_evals(defn, cases, docs, on_case=lambda i, n: prog.detail("evaluate", f"case {i}/{n}"))
        summ = summarize(verdicts)
        ts = int(time.time())
        (out / f"reeval-{ts}.json").write_text(json.dumps(
            {"created_at": ts, "agent_version": defn.version, "summary": summ, "transcripts": transcripts}, indent=2, default=str))
        prog.done("evaluate", f"{summ['passed']}/{summ['total']} passed")
        prog.finish()
        print(f"re-evaluation: {summ['passed']}/{summ['total']} -> {out}/reeval-{ts}.json")
    except Exception as e:
        prog.fail(f"{type(e).__name__}: {e}")
        raise


if __name__ == "__main__":
    main()
