#!/usr/bin/env python3
"""ForgeAI workbench: JSON API over the factory + the built frontend in web/.

    .venv/bin/python server.py            # http://localhost:8765
"""
from __future__ import annotations

import io
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import uuid
import zipfile
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

ROOT = Path(__file__).resolve().parent
RUNS = ROOT / "runs"
WEB = ROOT / "web"
UPLOADS = ROOT / "uploads"
DRAFTS = UPLOADS / "drafts"
PORT = int(os.environ.get("PORT", "8765"))
HOST = os.environ.get("HOST", "127.0.0.1")          # render.yaml sets 0.0.0.0
MAX_FILES, MAX_FILE_MB = 12, 8                        # public-hosting limits
REVIEW_SCORE, REVIEW_GAP, REVIEW_JUDGE = 0.85, 0.15, 0.85

app = FastAPI(title="ForgeAI")
_agents: dict = {}
_jobs: dict[str, dict] = {}
_lock = threading.Lock()
_chunk_cache: dict = {}


def _read_json(p: Path, default=None):
    try:
        return json.loads(p.read_text())
    except Exception:
        return default


def _safe(name: str) -> str:
    if not re.fullmatch(r"[A-Za-z0-9_\-]{1,60}", name or ""):
        raise HTTPException(400, "bad name")
    return name


def _run_dir(name: str) -> Path:
    d = RUNS / _safe(name)
    if not d.is_dir():
        raise HTTPException(404, "build not found")
    return d


def _pid_alive(pid) -> bool:
    try:
        os.kill(int(pid), 0)
        return True
    except (OSError, ValueError, TypeError):
        return False


def _running(name: str) -> bool:
    """A build is running if this server launched it and it hasn't exited, or (CLI builds, or after a
    server restart) its progress says running and the recorded pipeline process is still alive."""
    j = _jobs.get(name)
    if j:
        return j["proc"].poll() is None
    d = RUNS / name
    prog = _read_json(d / "progress.json")
    meta = _read_json(d / "meta.json", {}) or {}
    return bool(prog and prog.get("status") == "running" and _pid_alive(meta.get("pid")))


def _busy() -> bool:
    return any(j["proc"].poll() is None for j in _jobs.values())


def _final(its):
    if not its:
        return None
    kept = [i for i in its if i.get("kept", True)]
    return (kept[-1] if kept else its[0])["summary"]


def _created(d: Path, meta: dict) -> float:
    if meta.get("created_at"):
        return meta["created_at"]
    for f in ("brief.txt", "run.log", "requirements.json"):
        if (d / f).exists():
            return (d / f).stat().st_mtime
    return d.stat().st_mtime


def _status(d: Path, meta: dict, prog: dict, final, calib) -> tuple[str, list[str]]:
    """Build status with the reasons a human should look at it. Rules are shown in the UI."""
    if _running(d.name):
        return "running", []
    if (prog or {}).get("status") == "failed" or meta.get("status") == "failed":
        return "failed", [(prog or {}).get("error") or meta.get("error") or "the build stopped with an error"]
    if not (d / "report.md").exists():
        if (prog or {}).get("status") == "running":
            return "failed", ["the build process stopped before finishing (server restart or crash)"]
        return "incomplete", ["no final report"]
    reasons = []
    if final and final["overall"] < REVIEW_SCORE:
        reasons.append(f"final score {final['overall'] * 100:.0f}% is below {REVIEW_SCORE * 100:.0f}%")
    if final and final.get("dev") is not None and final.get("holdout") is not None and final["dev"] - final["holdout"] > REVIEW_GAP:
        reasons.append("held-out score is more than 15 points below dev (possible overfitting)")
    if calib and calib.get("agreement") is not None and calib["agreement"] < REVIEW_JUDGE:
        reasons.append(f"judge agreement {calib['agreement'] * 100:.0f}% is below {REVIEW_JUDGE * 100:.0f}%")
    return ("needs_review" if reasons else "ready"), reasons


def _summary(d: Path) -> dict:
    meta = _read_json(d / "meta.json", {}) or {}
    prog = _read_json(d / "progress.json")
    its = _read_json(d / "iterations.json", []) or []
    agent = _read_json(d / "agent.json", {}) or _read_json(d / "agent_v0.json", {}) or {}
    req = _read_json(d / "requirements.json", {}) or {}
    calib = _read_json(d / "judge_calibration.json")
    final = _final(its)
    status, reasons = _status(d, meta, prog, final, calib)
    created = _created(d, meta)
    docs_dir = agent.get("docs_dir") or meta.get("docs_dir") or ""
    docs_path = Path(docs_dir) if Path(docs_dir).is_absolute() else ROOT / docs_dir
    ndocs = len([p for p in docs_path.glob("*") if p.is_file() and not p.name.startswith(".")]) if docs_dir and docs_path.is_dir() else None
    from forge import build_id
    return {
        "name": d.name,
        "build_id": meta.get("build_id") or build_id(d.name, created),
        "agent": agent.get("name") or req.get("agent_name"),
        "brief": (d / "brief.txt").read_text().strip() if (d / "brief.txt").exists() else "",
        "created_at": created,
        "finished_at": meta.get("finished_at") or ((d / "report.md").stat().st_mtime if (d / "report.md").exists() else None),
        "documents": ndocs,
        "tools": agent.get("tools", []),
        "score": final and final["overall"], "holdout": final and final["holdout"], "dev": final and final.get("dev"),
        "passed": final and final["passed"], "total": final and final["total"],
        "baseline": its[0]["summary"]["overall"] if its else None,
        "iterations": max(0, len(its) - 1), "kept": sum(1 for i in its[1:] if i.get("kept")),
        "complete": (d / "report.md").exists(),
        "gaps": req.get("unsupported_topics", []),
        "cases": len((_read_json(d / "evals.json", {}) or {}).get("cases", [])),
        "running": status == "running",
        "status": status, "status_reasons": reasons,
        "demo": str(docs_dir).startswith("demos/"),
        "judge_agreement": calib and calib.get("agreement"),
        "mode": meta.get("mode") or "auto",
    }


@app.get("/api/runs")
def list_runs():
    out = [_summary(d) for d in RUNS.glob("*/") if d.is_dir()]
    out.sort(key=lambda r: -r["created_at"])
    return out


# --------------------------------------------------------------- overview
ACTIVITY = {"brief": "Build started", "documents": "Documents inspected", "requirements": "Requirements generated",
            "groundability": "Groundability checked", "index": "Documents indexed", "agent": "Agent definition generated",
            "evalgen": "Evaluation cases created", "evaluate": "Evaluation completed", "diagnose": "Failures diagnosed",
            "optimize": "Optimization applied", "report": "Final report written"}


@app.get("/api/overview")
def overview():
    runs = list_runs()
    done = [r for r in runs if r["complete"]]
    events = []
    for r in runs:
        d = RUNS / r["name"]
        prog = _read_json(d / "progress.json")
        if prog:  # exact stage timestamps recorded by the pipeline
            for st in prog["stages"]:
                if st.get("ended_at") and st["status"] in ("done", "failed", "skipped"):
                    events.append({"at": st["ended_at"], "build": r["name"], "build_id": r["build_id"],
                                   "event": ACTIVITY.get(st["id"], st["label"]) if st["status"] == "done" else f"{st['label']} {st['status']}",
                                   "detail": st.get("detail", ""), "status": st["status"]})
        else:  # older builds: artifact write times
            for f, ev, det in [("requirements.json", "Requirements generated", f"{len(r['gaps'])} gap(s) flagged"),
                               ("agent_v0.json", "Agent definition generated", f"tools: {', '.join(r['tools']) or 'none'}"),
                               ("evals.json", "Evaluation cases created", f"{r['cases']} cases"),
                               ("iterations.json", "Evaluation completed", f"{r['iterations']} optimization iteration(s)"),
                               ("report.md", "Final report written", f"final {r['passed']}/{r['total']}" if r["total"] else "")]:
                if (d / f).exists():
                    events.append({"at": (d / f).stat().st_mtime, "build": r["name"], "build_id": r["build_id"],
                                   "event": ev, "detail": det, "status": "done", "approximate": True})
    events.sort(key=lambda e: -e["at"])
    avg = lambda xs: (sum(xs) / len(xs)) if xs else None
    return {
        "kpis": {
            "total": len(runs),
            "ready": sum(r["status"] == "ready" for r in runs),
            "needs_review": sum(r["status"] == "needs_review" for r in runs),
            "failed": sum(r["status"] == "failed" for r in runs),
            "running": sum(r["status"] == "running" for r in runs),
            "avg_score": avg([r["score"] for r in done if r["score"] is not None]),
            "avg_iterations": avg([r["iterations"] for r in done]),
        },
        "review_rules": [f"final score below {REVIEW_SCORE * 100:.0f}%",
                         "held-out score more than 15 points below dev",
                         f"judge agreement below {REVIEW_JUDGE * 100:.0f}%"],
        "activity": events[:25],
    }


# -------------------------------------------------------------- build detail
def _chunk_texts(name: str, agent: dict, ids: set[str]) -> dict:
    """Text of the chunks retrieval surfaced, using the agent's own chunking."""
    if not agent or not ids:
        return {}
    from forgeai.ingest import chunk_documents, load_folder
    from forgeai.runtime import resolve_docs
    r = agent.get("retrieval", {})
    key = (name, agent.get("docs_dir"), r.get("chunk_size"), r.get("overlap"))
    if key not in _chunk_cache:
        try:
            docs = load_folder(resolve_docs(agent["docs_dir"]))
            _chunk_cache[key] = {c.id: c.text for c in chunk_documents(docs, r.get("chunk_size", 180), r.get("overlap", 40))}
        except Exception:
            _chunk_cache[key] = {}
    allc = _chunk_cache[key]
    return {i: allc[i][:1200] for i in ids if i in allc}


@app.get("/api/runs/{name}")
def get_run(name: str):
    d = _run_dir(name)
    evals = _read_json(d / "evals.json", {}) or {}
    agent = _read_json(d / "agent.json")
    transcripts = _read_json(d / "final_transcripts.json", []) or []
    ids = {r["id"] for t in transcripts for r in t.get("retrieved", [])} | {c for t in transcripts for c in t.get("citations", [])}
    from forgeai.retrieval import pick_embed_model
    emb = pick_embed_model()
    reevals = sorted(d.glob("reeval-*.json"))
    return {
        **_summary(d),
        "meta": _read_json(d / "meta.json", {}),
        "progress": _read_json(d / "progress.json"),
        "requirements": _read_json(d / "requirements.json"),
        "agent_v0": _read_json(d / "agent_v0.json"),
        "agent": agent,
        "evals": evals.get("cases", []),
        "eval_stats": evals.get("stats", {}),
        "iterations": _read_json(d / "iterations.json", []),
        "transcripts": transcripts,
        "calibration": _read_json(d / "judge_calibration.json"),
        "usage": _read_json(d / "usage.json"),
        "report_md": (d / "report.md").read_text() if (d / "report.md").exists() else "",
        "scorecard_md": (d / "scorecard.md").read_text() if (d / "scorecard.md").exists() else "",
        "log": (d / "run.log").read_text().splitlines()[-600:] if (d / "run.log").exists() else [],
        "chunks": _chunk_texts(name, agent, ids),
        "retrieval_runtime": {"method": "Hybrid: BM25 + embeddings (reciprocal-rank fusion)" if emb else "Lexical: BM25 ranking + IDF-weighted relevance",
                              "embedding_model": emb, "relevance": "IDF-weighted share of query terms found in the chunk" + (" blended with cosine similarity" if emb else "")},
        "reevals": [_read_json(p) | {"file": p.name} for p in reevals],
    }


@app.get("/api/runs/{name}/documents")
def run_documents(name: str):
    d = _run_dir(name)
    from forgeai.ingest import inspect_folder
    from forgeai.runtime import resolve_docs
    agent = _read_json(d / "agent.json") or _read_json(d / "agent_v0.json") or {}
    docs_dir = agent.get("docs_dir") or (_read_json(d / "meta.json", {}) or {}).get("docs_dir")
    if not docs_dir or not resolve_docs(docs_dir).is_dir():
        raise HTTPException(404, "this build's documents are no longer on the server")
    return {"docs_dir": docs_dir if not Path(docs_dir).is_absolute() else Path(docs_dir).name,
            "files": inspect_folder(resolve_docs(docs_dir))}


@app.get("/api/runs/{name}/documents/preview")
def run_document_preview(name: str, file: str):
    d = _run_dir(name)
    from forgeai.ingest import read_document
    from forgeai.runtime import resolve_docs
    agent = _read_json(d / "agent.json") or _read_json(d / "agent_v0.json") or {}
    base = resolve_docs(agent.get("docs_dir", "")).resolve()
    path = (base / file).resolve()
    if base not in path.parents or not path.is_file():
        raise HTTPException(404, "document not found")
    try:
        doc = read_document(path, file)
    except ValueError as e:
        raise HTTPException(422, f"Could not parse this file: {e}")
    if doc.kind == "table":
        return {"name": file, "kind": "table", "columns": doc.columns, "rows": doc.rows[:50], "total_rows": len(doc.rows)}
    return {"name": file, "kind": "text", "text": doc.text[:8000], "truncated": len(doc.text) > 8000, "words": len(doc.text.split())}


class PromptEdit(BaseModel):
    prompt_sections: dict[str, str]


@app.put("/api/runs/{name}/agent")
def edit_agent(name: str, body: PromptEdit):
    d = _run_dir(name)
    from forgeai.models import AgentDefinition
    agent = AgentDefinition.model_validate_json((d / "agent.json").read_text())
    unknown = set(body.prompt_sections) - set(agent.prompt_sections)
    if unknown:
        raise HTTPException(400, f"unknown prompt sections: {sorted(unknown)}")
    changed = [k for k, v in body.prompt_sections.items() if v.strip() != agent.prompt_sections[k].strip()]
    if not changed:
        return {"agent": agent.model_dump(), "changed": []}
    for k in changed:
        agent.prompt_sections[k] = body.prompt_sections[k].strip()
    agent.version += 1
    agent.changelog.append(f"v{agent.version}: manual edit of {', '.join(changed)} (workbench) — not yet evaluated")
    (d / "agent.json").write_text(agent.model_dump_json(indent=2))
    return {"agent": agent.model_dump(), "changed": changed}


@app.post("/api/runs/{name}/reeval")
def start_reeval(name: str):
    d = _run_dir(name)
    if not (d / "evals.json").exists() or not (d / "agent.json").exists():
        raise HTTPException(409, "this build has no exam or agent to evaluate")
    if _busy():
        raise HTTPException(429, "Another job is running on the factory — try again when it finishes.")
    proc = subprocess.Popen([sys.executable, str(ROOT / "forge.py"), "--reeval", str(d)], cwd=ROOT,
                            stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
    _jobs[f"{name}:reeval"] = {"proc": proc, "started": time.time()}
    return {"started": True}


@app.get("/api/runs/{name}/reeval")
def reeval_status(name: str):
    d = _run_dir(name)
    return {"running": _running(f"{name}:reeval"), "progress": _read_json(d / "reeval_progress.json")}


@app.get("/api/runs/{name}/export")
def export_build(name: str):
    d = _run_dir(name)
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for p in sorted(d.iterdir()):
            if p.is_file() and p.suffix in (".json", ".md", ".txt", ".log"):
                z.write(p, f"{name}/{p.name}")
    buf.seek(0)
    return StreamingResponse(buf, media_type="application/zip",
                             headers={"Content-Disposition": f'attachment; filename="{name}_artifacts.zip"'})


@app.post("/api/runs/{name}/retry")
def retry(name: str):
    d = _run_dir(name)
    launch = _read_json(d / "launch.json")
    if not launch:
        raise HTTPException(409, "this build has no recorded inputs to retry with")
    if _busy():
        raise HTTPException(429, "Another agent is being built right now — try again in a few minutes.")
    return _launch(launch["brief"], Path(launch["docs"]), name, launch.get("max_iters", 3), launch.get("requirements"))


# ------------------------------------------------------------------- chat
class Ask(BaseModel):
    question: str


@app.post("/api/runs/{name}/chat")
def chat(name: str, body: Ask):
    d = _run_dir(name)
    if not (d / "agent.json").exists():
        raise HTTPException(409, "this build has not produced an agent yet")
    q = body.question.strip()[:1000]
    if not q:
        raise HTTPException(400, "empty question")
    from forgeai.runtime import Agent
    key = (name, (d / "agent.json").stat().st_mtime)
    with _lock:
        if key not in _agents:
            _agents[key] = Agent.load(d / "agent.json")
        agent = _agents[key]
    t0 = time.time()
    try:
        r = agent.ask(q)
    except Exception as e:
        raise HTTPException(502, f"The model call failed: {e}")
    texts = {c.id: c.text for c in agent.index.chunks}
    out = r.to_dict()
    out.update(latency_ms=int((time.time() - t0) * 1000), model=agent.model, model_note=agent.model_note)
    out["sources"] = [{"id": c, "text": (texts.get(c) or next((x["result"] for x in r.tool_calls if f"tool:{x['tool']}" == c), ""))[:800]}
                      for c in r.citations]
    out["retrieved_text"] = {x["id"]: texts.get(x["id"], "")[:600] for x in out.get("retrieved", [])}
    return out


# ------------------------------------------------------------ build launch
def _launch(brief: str, docs: Path, name: str, max_iters: int, requirements: str | None = None) -> dict:
    out = RUNS / name
    out.mkdir(parents=True, exist_ok=True)
    max_iters = max(0, min(3, int(max_iters)))
    (out / "launch.json").write_text(json.dumps({"brief": brief, "docs": str(docs), "max_iters": max_iters,
                                                 "requirements": requirements}, indent=2))
    cmd = [sys.executable, str(ROOT / "forge.py"), "--brief", brief, "--docs", str(docs),
           "--out", str(out), "--max-iters", str(max_iters)]
    cmd += ["--requirements", requirements] if requirements else ["--auto"]
    proc = subprocess.Popen(cmd, cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
    _jobs[name] = {"proc": proc, "started": time.time()}
    return {"name": name}


def _unique(name: str) -> str:
    name = re.sub(r"[^A-Za-z0-9_\-]+", "_", (name or "").strip())[:44].strip("_") or "agent"
    return f"{name}_{int(time.time()) % 100000}" if (RUNS / name).exists() or name in _jobs else name


async def _save_uploads(files: list[UploadFile], dest: Path) -> int:
    if len(files) > MAX_FILES:
        raise HTTPException(400, f"Upload at most {MAX_FILES} documents.")
    dest.mkdir(parents=True, exist_ok=True)
    n = 0
    for f in files:
        fname = Path(f.filename or "").name
        if not fname or fname.startswith("."):
            continue
        data = await f.read()
        if len(data) > MAX_FILE_MB * 1024 * 1024:
            raise HTTPException(400, f"{fname} is larger than {MAX_FILE_MB} MB.")
        (dest / fname).write_bytes(data)
        n += 1
    if not n:
        raise HTTPException(400, "Upload at least one document.")
    return n


@app.post("/api/forge")
async def forge(brief: str = Form(...), name: str = Form(...), max_iters: int = Form(3), files: list[UploadFile] = File(...)):
    """Unattended build (no clarification round) — kept for the CLI-style flow and scripts."""
    if _busy():
        raise HTTPException(429, "Another agent is being built right now — please try again in a few minutes.")
    if len(brief) > 4000:
        raise HTTPException(400, "Keep the brief under 4000 characters.")
    name = _unique(name)
    await _save_uploads(files, UPLOADS / name)
    return _launch(brief, UPLOADS / name, name, max_iters)


# ------------------------------------------- interactive build (draft flow)
def _draft_dir(did: str) -> Path:
    d = DRAFTS / _safe(did)
    if not d.is_dir():
        raise HTTPException(404, "draft not found — start the analysis again")
    return d


@app.post("/api/drafts")
async def create_draft(brief: str = Form(...), files: list[UploadFile] = File(...)):
    """Step 1: inspect the documents and draft requirements + clarifying questions. Nothing is built yet."""
    brief = brief.strip()
    if len(brief) < 30:
        raise HTTPException(400, "Write at least a sentence or two (30+ characters) so the factory knows the scope.")
    if len(brief) > 4000:
        raise HTTPException(400, "Keep the brief under 4000 characters.")
    did = uuid.uuid4().hex[:10]
    d = DRAFTS / did
    await _save_uploads(files, d / "docs")
    (d / "brief.txt").write_text(brief)
    from forgeai.ingest import inspect_folder, load_folder
    from forgeai.intake import draft_requirements
    inv = inspect_folder(d / "docs")
    if not any(f["status"] == "parsed" for f in inv):
        raise HTTPException(422, "None of the uploaded files could be parsed. " + "; ".join(f"{f['name']}: {f.get('error')}" for f in inv))
    try:
        draft = draft_requirements(brief, load_folder(d / "docs"))
    except Exception as e:
        raise HTTPException(502, f"The model call failed while analysing the brief: {e}")
    (d / "draft.json").write_text(draft.model_dump_json(indent=2))
    return {"id": did, "documents": inv, "draft": draft.model_dump()}


class Answers(BaseModel):
    answers: list[dict]   # [{question, answer}]


@app.post("/api/drafts/{did}/requirements")
def draft_requirements_ep(did: str, body: Answers):
    """Step 2: fold the requester's answers in (unanswered questions stay open), then check groundability."""
    d = _draft_dir(did)
    from forgeai.ingest import load_folder
    from forgeai.intake import Draft, finalize_requirements, groundability_guard
    draft = Draft.model_validate_json((d / "draft.json").read_text())
    qa = []
    for item in body.answers:
        a = (item.get("answer") or "").strip()
        qa.append({"question": item.get("question", ""), "answer": a, "source": "user" if a else "open"})
    docs = load_folder(d / "docs")
    try:
        req = finalize_requirements((d / "brief.txt").read_text(), docs, draft, qa, assumptions=[])
        req = groundability_guard(req, docs, log=lambda *a: None)
    except Exception as e:
        raise HTTPException(502, f"The model call failed while generating requirements: {e}")
    (d / "requirements.json").write_text(req.model_dump_json(indent=2))
    return req.model_dump()


class ReqBody(BaseModel):
    requirements: dict


def _clean_requirements(raw: dict):
    from forgeai.models import Requirements
    req = Requirements.model_validate(raw)
    # topics the guard moved to refuse earlier go back to "requested" so they are re-checked, not lost
    req.must_refuse_topics = [t for t in req.must_refuse_topics if not t.endswith("(not covered by documents)")]
    req.must_answer_topics = list(dict.fromkeys([*req.must_answer_topics, *req.unsupported_topics]))
    req.groundability, req.unsupported_topics = [], []
    return req


@app.post("/api/drafts/{did}/groundability")
def draft_regroundability(did: str, body: ReqBody):
    """Re-run the guard after the requester edits topics."""
    d = _draft_dir(did)
    from forgeai.ingest import load_folder
    from forgeai.intake import groundability_guard
    req = _clean_requirements(body.requirements)
    try:
        req = groundability_guard(req, load_folder(d / "docs"), log=lambda *a: None)
    except Exception as e:
        raise HTTPException(502, f"The model call failed during the groundability check: {e}")
    (d / "requirements.json").write_text(req.model_dump_json(indent=2))
    return req.model_dump()


class BuildReq(BaseModel):
    requirements: dict
    name: str = "agent"
    max_iters: int = 3


@app.post("/api/drafts/{did}/build")
def draft_build(did: str, body: BuildReq):
    """Step 3: build from requirements the requester has reviewed."""
    d = _draft_dir(did)
    if _busy():
        raise HTTPException(429, "Another agent is being built right now — please try again in a few minutes.")
    from forgeai.models import Requirements
    req = Requirements.model_validate(body.requirements)
    req.approved_by = "requester (web)"
    name = _unique(body.name)
    out = RUNS / name
    out.mkdir(parents=True, exist_ok=True)
    docs = UPLOADS / name
    if docs.exists():
        shutil.rmtree(docs)
    shutil.copytree(d / "docs", docs)
    (out / "approved_requirements.json").write_text(req.model_dump_json(indent=2))
    return _launch((d / "brief.txt").read_text(), docs, name, body.max_iters, str(out / "approved_requirements.json"))


# --------------------------------------------------------------- samples
SAMPLES = {
    "hr": {"title": "HR policy assistant", "dir": "demos/hr_policy", "tagline": "Leave policy, employee handbook, HR FAQ"},
    "procurement": {"title": "Ship-spares procurement assistant", "dir": "demos/ship_spares",
                    "tagline": "Spares catalogue CSV, supplier terms, procurement policy"},
    "it": {"title": "IT helpdesk (unseen brief)", "dir": "demos/_holdout_it", "tagline": "Word + text files; written after the factory was built"},
}


@app.get("/api/samples")
def samples():
    out = []
    for key, s in SAMPLES.items():
        d = ROOT / s["dir"]
        out.append({"id": key, "title": s["title"], "tagline": s["tagline"],
                    "brief": (d / "brief.txt").read_text().strip(),
                    "docs": sorted(p.name for p in (d / "docs").iterdir() if p.is_file() and not p.name.startswith("."))})
    return out


@app.get("/api/samples/{sid}/file")
def sample_file(sid: str, file: str):
    s = SAMPLES.get(sid)
    if not s:
        raise HTTPException(404, "unknown sample")
    base = (ROOT / s["dir"] / "docs").resolve()
    path = (base / file).resolve()
    if base not in path.parents or not path.is_file():
        raise HTTPException(404, "file not found")
    return FileResponse(path, filename=path.name)


class SampleReq(BaseModel):
    sample: str
    max_iters: int = 1


@app.post("/api/forge/sample")
def forge_sample(body: SampleReq):
    s = SAMPLES.get(body.sample)
    if not s:
        raise HTTPException(404, "unknown sample")
    if _busy():
        raise HTTPException(429, "Another agent is being built right now — please try again in a few minutes.")
    name = _unique(f"{body.sample}_demo")
    d = ROOT / s["dir"]
    return _launch((d / "brief.txt").read_text().strip(), d / "docs", name, body.max_iters)


# ------------------------------------------------------------------ jobs
@app.get("/api/jobs/{name}")
def job(name: str):
    d = RUNS / _safe(name)
    j = _jobs.get(name)
    running = _running(name)
    error = ""
    if j and not running and j["proc"].returncode:
        error = (j["proc"].stderr.read() if j["proc"].stderr else "")[-2000:]
    prog = _read_json(d / "progress.json")
    if prog and prog.get("status") == "failed":
        error = error or prog.get("error") or "build failed"
    if prog and prog.get("status") == "running" and not running:
        error = error or "The build process is not running any more (the server restarted). Retry the build."
    lines = (d / "run.log").read_text().splitlines() if (d / "run.log").exists() else []
    return {"name": name, "running": running, "progress": prog, "done": (d / "report.md").exists() and not running,
            "error": error, "elapsed": int(time.time() - j["started"]) if j else None,
            "retryable": (d / "launch.json").exists(), "log": lines[-500:]}


# ----------------------------------------------------------------- tools
TOOL_CATEGORY = {"csv_lookup": "Structured data", "calculator": "Computation", "current_date": "Time",
                 "weather": "Public HTTP API"}


@app.get("/api/tools")
def tools():
    from forgeai.tools import REGISTRY
    runs = list_runs()
    out = []
    for name, t in REGISTRY.items():
        users = [r for r in runs if name in r["tools"]]
        out.append({"name": name, "description": t.description, "category": TOOL_CATEGORY.get(name, "Other"),
                    "args": t.args_schema, "triggers": t.triggers, "needs_table": t.needs_table,
                    "network": name == "weather",
                    "status": "available",
                    "attached_to": [{"name": r["name"], "build_id": r["build_id"]} for r in users],
                    "considered": len(runs)})
    return out


@app.get("/api/health")
def health():
    from forgeai import llm
    models = llm.available_models()
    return {"provider": llm.PROVIDER, "reachable": bool(models), "ollama": bool(models),
            "gen_model": llm.GEN_MODEL, "judge_model": llm.JUDGE_MODEL, "agent_model": llm.AGENT_MODEL,
            "models_ready": all(m in models for m in (llm.GEN_MODEL, llm.JUDGE_MODEL)),
            "missing": [m for m in (llm.GEN_MODEL, llm.JUDGE_MODEL) if m not in models],
            "busy": _busy()}


@app.middleware("http")
async def revalidate(request, call_next):
    resp = await call_next(request)
    if not request.url.path.startswith(("/api/", "/assets/")):
        resp.headers["Cache-Control"] = "no-cache"
    return resp


if (WEB / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=WEB / "assets"), name="assets")


@app.get("/{path:path}")
def spa(path: str):
    p = (WEB / path).resolve()
    if path and WEB.resolve() in p.parents and p.is_file():
        return FileResponse(p)
    return FileResponse(WEB / "index.html")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host=HOST, port=PORT, log_level="warning")
