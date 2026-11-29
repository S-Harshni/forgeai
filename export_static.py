#!/usr/bin/env python3
"""Export the workbench + all recorded builds as a static site (docs/) for GitHub Pages.

    (cd frontend && npx vite build) && .venv/bin/python export_static.py

Every read-only view works from the exported JSON. Anything that needs a model (analysis, builds,
re-evaluation, live chat) tells the visitor to use the live app instead of pretending.
"""
import json
import shutil
from pathlib import Path

import server
from forgeai.ingest import read_document
from forgeai.runtime import resolve_docs

ROOT = Path(__file__).resolve().parent
WEB = ROOT / "web"
OUT = ROOT / "docs"


def main():
    if not (WEB / "index.html").exists():
        raise SystemExit("web/ is empty — build the frontend first: (cd frontend && npx vite build)")
    if OUT.exists():
        shutil.rmtree(OUT)
    shutil.copytree(WEB, OUT)
    html = (OUT / "index.html").read_text()
    html = html.replace("<head>", "<head>\n  <script>window.FORGE_STATIC = true;</script>", 1)
    (OUT / "index.html").write_text(html)
    (OUT / ".nojekyll").write_text("")
    data = OUT / "data"
    (data / "runs").mkdir(parents=True)
    (data / "docs").mkdir()

    runs = [r for r in server.list_runs() if r["complete"]]
    for r in runs:
        r["running"] = False
    (data / "runs.json").write_text(json.dumps(runs))
    (data / "overview.json").write_text(json.dumps(server.overview()))
    (data / "tools.json").write_text(json.dumps(server.tools()))
    (data / "samples.json").write_text(json.dumps(server.samples()))
    for r in runs:
        run = server.get_run(r["name"])
        if run.get("meta"):
            run["meta"].pop("pid", None)
        (data / "runs" / f"{r['name']}.json").write_text(json.dumps(run, default=str))
        try:
            inv = server.run_documents(r["name"])
            base = resolve_docs(run["agent"]["docs_dir"])
            previews = {}
            for f in inv["files"]:
                if f["status"] != "parsed":
                    continue
                doc = read_document(base / f["name"], f["name"])
                previews[f["name"]] = ({"name": f["name"], "kind": "table", "columns": doc.columns, "rows": doc.rows[:50], "total_rows": len(doc.rows)}
                                       if doc.kind == "table" else
                                       {"name": f["name"], "kind": "text", "text": doc.text[:8000], "truncated": len(doc.text) > 8000, "words": len(doc.text.split())})
            inv["previews"] = previews
            (data / "docs" / f"{r['name']}.json").write_text(json.dumps(inv))
        except Exception as e:  # documents missing on this machine: the page shows a clear error
            print(f"  documents for {r['name']} not exported: {e}")
        print(f"exported {r['name']}")
    print(f"static site written to {OUT}")


if __name__ == "__main__":
    main()
