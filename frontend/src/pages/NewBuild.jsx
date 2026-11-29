import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, FileText, FileSpreadsheet, Loader2, Play, Plus, RefreshCw, Sparkles, Upload, X, CircleHelp, ShieldAlert } from "lucide-react";
import { PageHeader } from "@/components/app/Layout";
import { Panel, PanelHead, ErrorNote, Note, Mono } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { api, postJSON, STATIC, LIVE_URL } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import { useRuns } from "@/lib/runs";
import { bytes, cn } from "@/lib/utils";

const ACCEPT = [".pdf", ".txt", ".md", ".csv", ".docx", ".json"];
const MAX_FILES = 12, MAX_MB = 8;

function FileIcon({ name }) {
  return /\.(csv|json)$/i.test(name) ? <FileSpreadsheet className="size-3.5 text-data" /> : <FileText className="size-3.5 text-muted" />;
}

export default function NewBuild() {
  const nav = useNavigate();
  const { refresh, health } = useRuns();
  const samples = useApi("/api/samples");
  const [brief, setBrief] = useState("");
  const [files, setFiles] = useState([]);
  const [fileErr, setFileErr] = useState("");
  const [phase, setPhase] = useState("input"); // input | analyzing | questions | finalizing | review | rechecking | launching
  const [error, setError] = useState("");
  const [draft, setDraft] = useState(null);      // {id, documents, draft}
  const [answers, setAnswers] = useState({});
  const [req, setReq] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [name, setName] = useState("");
  const [iters, setIters] = useState("3");
  const [newTopic, setNewTopic] = useState({ answer: "", refuse: "" });
  const input = useRef(null);
  const busy = ["analyzing", "finalizing", "rechecking", "launching"].includes(phase);
  const locked = phase !== "input";

  const add = (list) => {
    const bad = [];
    const next = [...files];
    for (const f of list) {
      const ext = f.name.slice(f.name.lastIndexOf(".")).toLowerCase();
      if (!ACCEPT.includes(ext)) bad.push(`${f.name}: unsupported type`);
      else if (f.size > MAX_MB * 1048576) bad.push(`${f.name}: over ${MAX_MB} MB`);
      else if (next.some((x) => x.name === f.name)) continue;
      else if (next.length >= MAX_FILES) bad.push(`${f.name}: limit of ${MAX_FILES} files`);
      else next.push(f);
    }
    setFiles(next); setFileErr(bad.join(" · "));
  };

  const loadSample = async (s) => {
    try {
      const fs = await Promise.all(s.docs.map(async (d) => {
        const r = await fetch(`/api/samples/${s.id}/file?file=${encodeURIComponent(d)}`);
        if (!r.ok) throw new Error(`could not fetch ${d}`);
        return new File([await r.blob()], d);
      }));
      setBrief(s.brief); setFiles(fs); setFileErr(""); setName(`${s.id}_demo`);
      toast.success(`Loaded demo inputs: ${s.title}`, { description: `${fs.length} documents, fetched from the server` });
    } catch (e) { toast.error("Couldn’t load the demo inputs", { description: e.message }); }
  };

  const analyze = async () => {
    setError("");
    if (brief.trim().length < 30) return setError("Write at least a sentence or two (30+ characters) describing what the agent is for.");
    if (!files.length) return setError("Add at least one document for the agent to answer from.");
    setPhase("analyzing");
    const fd = new FormData();
    fd.append("brief", brief.trim());
    files.forEach((f) => fd.append("files", f));
    try {
      const d = await api("/api/drafts", { method: "POST", body: fd });
      setDraft(d); setAnswers({}); setPhase("questions");
    } catch (e) { setError(e.message); setPhase("input"); }
  };

  const finalize = async () => {
    setPhase("finalizing"); setError("");
    try {
      const r = await postJSON(`/api/drafts/${draft.id}/requirements`, {
        answers: draft.draft.questions.map((q) => ({ question: q, answer: answers[q] || "" })),
      });
      setReq(r); setDirty(false); setPhase("review");
      if (!name) setName((r.agent_name || "agent").toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 40));
    } catch (e) { setError(e.message); setPhase("questions"); }
  };

  const recheck = async () => {
    setPhase("rechecking"); setError("");
    try { const r = await postJSON(`/api/drafts/${draft.id}/groundability`, { requirements: req }); setReq(r); setDirty(false); }
    catch (e) { setError(e.message); }
    setPhase("review");
  };

  const build = async () => {
    if (dirty) return setError("You edited the requirements. Re-check groundability before building so the guard sees the final topics.");
    setPhase("launching"); setError("");
    try {
      const r = await postJSON(`/api/drafts/${draft.id}/build`, { requirements: req, name: name || "agent", max_iters: Number(iters) });
      toast.success("Build started", { description: `${r.name} — stage progress is live on the build page` });
      await refresh();
      nav(`/history/${r.name}`);
    } catch (e) { setError(e.message); setPhase("review"); }
  };

  const reset = () => { setPhase("input"); setDraft(null); setReq(null); setAnswers({}); setError(""); };
  const edit = (patch) => { setReq((r) => ({ ...r, ...patch })); setDirty(true); };
  const removeTopic = (key, t) => edit({ [key]: req[key].filter((x) => x !== t) });
  const addTopic = (key, field) => {
    const v = newTopic[field].trim();
    if (!v) return;
    edit({ [key]: [...req[key], v] }); setNewTopic((n) => ({ ...n, [field]: "" }));
  };
  const inv = Object.fromEntries((draft?.documents || []).map((d) => [d.name, d]));
  const gaps = req?.groundability?.filter((v) => v.status === "unsupported") || [];

  if (STATIC) return (
    <>
      <PageHeader title="New Agent Build" sub="Brief → requirements → groundability → agent → exam → judge → repair → report" />
      <div className="p-6"><Note tone="info">This is the static copy of ForgeAI — it has no model behind it, so it can’t build. Use the live workbench: <a className="text-data underline" href={`${LIVE_URL}/#/new`}>{LIVE_URL}</a></Note></div>
    </>
  );

  return (
    <>
      <PageHeader title="New Agent Build" sub="Brief → requirements → groundability → agent → exam → judge → repair → report. Nothing is built until you approve the requirements."
        actions={locked && <Button size="sm" variant="ghost" onClick={reset} disabled={busy}><RefreshCw />Start over</Button>} />
      <div className="grid gap-4 p-5 lg:p-6 xl:grid-cols-[400px_minmax(0,1fr)]">
        {/* ---------------- left: inputs ---------------- */}
        <div className="space-y-4">
          <Panel>
            <PanelHead title="Business brief" sub="what the requester wrote" />
            <div className="space-y-2 p-4">
              <label htmlFor="brief" className="sr-only">Business brief</label>
              <Textarea id="brief" rows={8} maxLength={4000} value={brief} disabled={locked} onChange={(e) => setBrief(e.target.value)}
                placeholder="e.g. An assistant for our vessel crews that answers questions about the safety management manual — drills, permits to work, incident reporting. Short answers that cite the section. It must not give medical advice." />
              <div className="flex justify-between text-2xs text-faint"><span>Say who it’s for, what it must answer, and what it must never do.</span><span className="font-mono">{brief.length}/4000</span></div>
            </div>
          </Panel>

          <Panel>
            <PanelHead title="Documents" sub={`${files.length} file${files.length === 1 ? "" : "s"}`} />
            <div className="space-y-3 p-4">
              {!locked && (
                <div role="button" tabIndex={0} onClick={() => input.current?.click()} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && input.current?.click()}
                  onDragOver={(e) => { e.preventDefault(); e.currentTarget.dataset.over = 1; }} onDragLeave={(e) => delete e.currentTarget.dataset.over}
                  onDrop={(e) => { e.preventDefault(); delete e.currentTarget.dataset.over; add(e.dataTransfer.files); }}
                  className="flex cursor-pointer flex-col items-center gap-1 rounded border border-dashed border-strong bg-bg/40 px-4 py-5 text-center hover:border-accent/50 data-[over]:border-accent data-[over]:bg-accent/5">
                  <Upload className="size-4 text-muted" />
                  <div className="text-sm"><span className="text-fg">Drop files</span> <span className="text-muted">or click to choose</span></div>
                  <div className="text-2xs text-faint">PDF · DOCX · TXT · MD · CSV · JSON — up to {MAX_FILES} files, {MAX_MB} MB each</div>
                  <input ref={input} type="file" multiple hidden accept={ACCEPT.join(",")} onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
                </div>
              )}
              {fileErr && <p className="text-xs text-bad">{fileErr}</p>}
              {files.length > 0 && (
                <ul className="divide-y divide-border/70 rounded border">
                  {files.map((f) => {
                    const st = inv[f.name];
                    return (
                      <li key={f.name} className="flex items-center gap-2 px-2.5 py-1.5">
                        <FileIcon name={f.name} />
                        <div className="min-w-0 flex-1"><div className="truncate font-mono text-xs">{f.name}</div>
                          <div className="text-2xs text-faint">{bytes(f.size)}{st?.status === "parsed" && (st.kind === "table" ? ` · ${st.rows} rows, ${st.columns?.length} columns` : ` · ${st.words} words`)}</div></div>
                        {!st ? <Badge tone="muted">{phase === "analyzing" ? "parsing…" : "not processed"}</Badge>
                          : st.status === "parsed" ? <Badge tone="ok">parsed</Badge> : <Badge tone="bad" title={st.error}>skipped</Badge>}
                        {!locked && <button onClick={() => setFiles(files.filter((x) => x !== f))} className="rounded p-0.5 text-faint hover:bg-hover hover:text-fg" aria-label={`Remove ${f.name}`}><X className="size-3.5" /></button>}
                      </li>
                    );
                  })}
                </ul>
              )}
              {draft?.documents?.filter((d) => d.status === "skipped").map((d) => <p key={d.name} className="text-xs text-bad">{d.name}: {d.error}</p>)}
            </div>
          </Panel>

          {!locked && samples.data && (
            <Panel>
              <PanelHead title="Demo inputs" sub="bundled briefs + documents" />
              <ul className="divide-y divide-border/70">
                {samples.data.map((s) => (
                  <li key={s.id} className="flex items-center gap-3 px-4 py-2.5">
                    <div className="min-w-0 flex-1"><div className="text-sm">{s.title}</div><div className="truncate text-xs text-faint">{s.tagline}</div></div>
                    <Button size="sm" onClick={() => loadSample(s)}>Load</Button>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>

        {/* ---------------- right: analysis ---------------- */}
        <div className="min-w-0 space-y-4">
          {error && <ErrorNote>{error}</ErrorNote>}
          {health && !health.models_ready && <ErrorNote>The model provider is unavailable ({health.missing?.join(", ") || "not reachable"}). Analysis and builds will fail until it’s back.</ErrorNote>}

          {phase === "input" && (
            <Panel>
              <PanelHead title="Brief analysis" />
              <div className="space-y-3 p-4">
                <ol className="space-y-1.5 text-sm text-muted">
                  <li><span className="font-mono text-2xs text-faint mr-2">1</span>Parse every document and report what could be read.</li>
                  <li><span className="font-mono text-2xs text-faint mr-2">2</span>Draft requirements and up to five clarifying questions for you to answer.</li>
                  <li><span className="font-mono text-2xs text-faint mr-2">3</span>Check every requested topic against the documents, with evidence.</li>
                  <li><span className="font-mono text-2xs text-faint mr-2">4</span>You review and edit the requirements, then build.</li>
                </ol>
                <Button variant="primary" onClick={analyze}><Sparkles />Analyze brief and documents</Button>
              </div>
            </Panel>
          )}
          {phase === "analyzing" && <Panel className="flex items-center gap-2 p-4 text-sm text-muted"><Loader2 className="size-4 animate-spin text-accent" />Parsing documents and drafting requirements with {health?.gen_model || "the generator model"}…</Panel>}

          {draft && (
            <Panel>
              <PanelHead title="Requirements extraction" sub="first draft, before your answers" />
              <div className="grid gap-4 p-4 md:grid-cols-2">
                <div><div className="label-xs mb-1">Scope</div><p className="text-sm">{draft.draft.scope || "—"}</p></div>
                <div className="grid grid-cols-2 gap-3"><div><div className="label-xs mb-1">Audience</div><p className="text-sm">{draft.draft.audience || "—"}</p></div>
                  <div><div className="label-xs mb-1">Tone</div><p className="text-sm">{draft.draft.tone || "—"}</p></div></div>
                <div><div className="label-xs mb-1">Topics the brief requests</div><div className="flex flex-wrap gap-1">{(draft.draft.requested_topics || []).map((t) => <Badge key={t} tone="muted">{t}</Badge>)}</div></div>
                <div><div className="label-xs mb-1">Likely must-refuse</div><div className="flex flex-wrap gap-1">{(draft.draft.must_refuse_topics || []).map((t) => <Badge key={t} tone="muted">{t}</Badge>)}</div></div>
              </div>
            </Panel>
          )}

          {draft && (phase === "questions" || phase === "finalizing") && (
            <Panel>
              <PanelHead title="Clarification questions" sub={`${draft.draft.questions.length} of max 5`} />
              <div className="space-y-4 p-4">
                {!draft.draft.questions.length && <p className="text-sm text-muted">The brief was specific enough — no clarifying questions.</p>}
                {draft.draft.questions.map((q, i) => (
                  <div key={q} className="space-y-1.5">
                    <label htmlFor={`q${i}`} className="flex gap-2 text-sm"><CircleHelp className="mt-0.5 size-4 shrink-0 text-faint" />{q}</label>
                    <Textarea id={`q${i}`} rows={2} value={answers[q] || ""} disabled={phase === "finalizing"} onChange={(e) => setAnswers({ ...answers, [q]: e.target.value })} placeholder="Your answer (leave blank to keep it open)" />
                  </div>
                ))}
                <Note tone="info" icon={ShieldAlert}>Unanswered questions stay <b>open</b> in the requirements — the factory will not invent an answer for you.</Note>
                <Button variant="primary" onClick={finalize} disabled={phase === "finalizing"}>
                  {phase === "finalizing" ? <><Loader2 className="animate-spin" />Generating requirements and checking the documents…</> : <>Generate requirements</>}
                </Button>
              </div>
            </Panel>
          )}

          {req && (
            <>
              <Panel>
                <PanelHead title="Requirements" sub={dirty ? "edited — re-check before building" : "review and edit"} actions={dirty && <Badge tone="warn">unsaved edits</Badge>} />
                <div className="grid gap-4 p-4 md:grid-cols-3">
                  <div className="md:col-span-3"><label className="label-xs" htmlFor="scope">Scope</label><Input id="scope" className="mt-1" value={req.scope} onChange={(e) => edit({ scope: e.target.value })} /></div>
                  <div><label className="label-xs" htmlFor="aud">Audience</label><Input id="aud" className="mt-1" value={req.audience} onChange={(e) => edit({ audience: e.target.value })} /></div>
                  <div><label className="label-xs" htmlFor="tone">Tone</label><Input id="tone" className="mt-1" value={req.tone} onChange={(e) => edit({ tone: e.target.value })} /></div>
                  <div><label className="label-xs" htmlFor="an">Agent name</label><Input id="an" className="mt-1" value={req.agent_name} onChange={(e) => edit({ agent_name: e.target.value })} /></div>
                  {[["must_answer_topics", "Must answer", "answer"], ["must_refuse_topics", "Must refuse", "refuse"]].map(([key, label, field]) => (
                    <div key={key} className="md:col-span-3">
                      <div className="label-xs mb-1.5">{label}</div>
                      <div className="flex flex-wrap gap-1.5">
                        {req[key].map((t) => (
                          <span key={t} className="inline-flex items-center gap-1 rounded border border-strong bg-raised pl-2 pr-1 h-6 text-xs">{t}
                            <button onClick={() => removeTopic(key, t)} aria-label={`Remove ${t}`} className="rounded p-0.5 text-faint hover:text-fg"><X className="size-3" /></button></span>
                        ))}
                        <form className="inline-flex" onSubmit={(e) => { e.preventDefault(); addTopic(key, field); }}>
                          <Input value={newTopic[field]} onChange={(e) => setNewTopic({ ...newTopic, [field]: e.target.value })} placeholder="add topic" className="h-6 w-32 text-xs" aria-label={`Add ${label.toLowerCase()} topic`} />
                          <Button size="icon" variant="ghost" type="submit" aria-label="Add"><Plus /></Button>
                        </form>
                      </div>
                    </div>
                  ))}
                  {req.clarifications?.length > 0 && (
                    <div className="md:col-span-3"><div className="label-xs mb-1.5">Clarifications</div>
                      <ul className="space-y-1 text-sm">{req.clarifications.map((c) => (
                        <li key={c.question} className="flex gap-2"><span className="text-muted">{c.question}</span><span className="ml-auto shrink-0">{c.source === "open" ? <Badge tone="warn">open</Badge> : <span className="text-fg">{c.answer}</span>}</span></li>
                      ))}</ul>
                    </div>
                  )}
                </div>
              </Panel>

              <Panel>
                <PanelHead title="Groundability" sub="can the documents support each requested topic?"
                  actions={<Button size="sm" onClick={recheck} disabled={phase === "rechecking"}>{phase === "rechecking" ? <Loader2 className="animate-spin" /> : <RefreshCw />}Re-check</Button>} />
                {gaps.length > 0 && (
                  <div className="p-4 pb-0"><Note><b>{gaps.length} requested topic{gaps.length > 1 ? "s are" : " is"} not supported by the documents:</b> {gaps.map((g) => g.topic).join(", ")}.
                    The agent will refuse {gaps.length > 1 ? "them" : "it"} instead of guessing. Add documents that cover {gaps.length > 1 ? "them" : "it"} if they’re needed.</Note></div>
                )}
                <Table>
                  <THead><tr><TH>Topic</TH><TH>Verdict</TH><TH className="text-right">Relevance</TH><TH>Evidence</TH></tr></THead>
                  <TBody>
                    {req.groundability.map((v) => (
                      <TR key={v.topic}>
                        <TD className="font-medium">{v.topic}</TD>
                        <TD>{v.status === "supported" ? <Badge tone="ok"><CheckCircle2 className="size-3" />Supported</Badge> : v.status === "partial" ? <Badge tone="warn">Partially supported</Badge> : <Badge tone="bad"><AlertTriangle className="size-3" />Unsupported</Badge>}</TD>
                        <TD className="text-right font-mono text-xs">{v.relevance.toFixed(2)}</TD>
                        <TD className="text-xs text-muted">{v.evidence ? <>“{v.evidence.slice(0, 180)}{v.evidence.length > 180 ? "…" : ""}” <Mono className="text-faint">{v.evidence_source}</Mono></> : v.reason || "No passage in the documents addresses this."}</TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </Panel>

              <Panel>
                <PanelHead title="Build" />
                <div className="flex flex-wrap items-end gap-3 p-4">
                  <div><label className="label-xs" htmlFor="bn">Build name</label><Input id="bn" className="mt-1 w-56" value={name} onChange={(e) => setName(e.target.value.replace(/[^A-Za-z0-9_-]/g, "_"))} /></div>
                  <div><div className="label-xs mb-1">Optimization iterations</div>
                    <Select value={iters} onChange={setIters} options={[0, 1, 2, 3].map((n) => ({ value: String(n), label: n === 3 ? "3 (maximum)" : n === 0 ? "0 (exam only)" : String(n) }))} /></div>
                  <Button variant="primary" size="lg" onClick={build} disabled={busy}>{phase === "launching" ? <Loader2 className="animate-spin" /> : <Play />}Build agent</Button>
                  <p className="basis-full text-xs text-faint">Runs on the server: index → agent definition → generated exam → evaluation → diagnosis → targeted repairs (≤ {iters}) → report. Expect 4–12 minutes.</p>
                </div>
              </Panel>
            </>
          )}
        </div>
      </div>
    </>
  );
}
