"""Stage-level build progress, written to progress.json as real work starts and finishes.

The web UI renders this file; nothing in it is simulated. A stage is only marked done
after the code that implements it has returned.
"""
from __future__ import annotations

import json
import os
import time
from pathlib import Path

STAGES = [
    ("brief", "Inspecting brief"),
    ("documents", "Inspecting documents"),
    ("requirements", "Generating requirements"),
    ("groundability", "Groundability analysis"),
    ("index", "Indexing documents"),
    ("agent", "Generating agent definition"),
    ("evalgen", "Generating evaluations"),
    ("evaluate", "Running evaluations"),
    ("diagnose", "Diagnosing failures"),
    ("optimize", "Optimizing"),
    ("report", "Generating final report"),
]


class Progress:
    def __init__(self, path: Path, stages=STAGES):
        self.path = Path(path)
        self.data = {
            "status": "running", "started_at": time.time(), "ended_at": None, "error": None,
            "stages": [{"id": k, "label": l, "status": "pending", "detail": "", "started_at": None, "ended_at": None}
                       for k, l in stages],
        }
        self.current: str | None = None
        self._write()

    def _stage(self, sid):
        return next(s for s in self.data["stages"] if s["id"] == sid)

    def _write(self):
        tmp = self.path.with_suffix(".tmp")
        tmp.write_text(json.dumps(self.data, indent=1))
        os.replace(tmp, self.path)

    def start(self, sid, detail=""):
        st = self._stage(sid)
        st.update(status="running", detail=detail, started_at=st["started_at"] or time.time())
        self.current = sid
        self._write()

    def detail(self, sid, detail):
        self._stage(sid)["detail"] = detail
        self._write()

    def done(self, sid, detail=None):
        st = self._stage(sid)
        st.update(status="done", ended_at=time.time(), started_at=st["started_at"] or time.time())
        if detail is not None:
            st["detail"] = detail
        self._write()

    def skip(self, sid, detail):
        self._stage(sid).update(status="skipped", detail=detail, ended_at=time.time())
        self._write()

    def fail(self, error: str):
        sid = self.current or self.data["stages"][0]["id"]
        st = self._stage(sid)
        st.update(status="failed", ended_at=time.time(), detail=(st["detail"] + " — " if st["detail"] else "") + "failed")
        self.data.update(status="failed", error=error, ended_at=time.time())
        self._write()

    def finish(self):
        self.data.update(status="done", ended_at=time.time())
        self._write()


class NullProgress:
    """Used when the optimizer runs outside a tracked build (e.g. tests)."""
    def start(self, *a, **k): pass
    def detail(self, *a, **k): pass
    def done(self, *a, **k): pass
    def skip(self, *a, **k): pass
