import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { marked } from "marked";
import { toast } from "sonner";
import { ArrowLeft, Download, FlaskConical, GitCompareArrows, MessagesSquare, RotateCcw, SlidersHorizontal, Search } from "lucide-react";
import { PageHeader } from "@/components/app/Layout";
import { Panel, PanelHead, Loading, ErrorNote, Note, Empty, KV, Bar, Mono } from "@/components/ui/misc";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StageList } from "@/components/app/StageList";
import { DocumentInventory } from "@/components/app/Documents";
import { api, exportUrl, forgetRun, postJSON, STATIC } from "@/lib/api";
import { usePoll, useRun } from "@/lib/hooks";
import { useRuns } from "@/lib/runs";
import { CAT_LABEL, TYPE_LABEL, TOOL_LABEL, dur, pct, pretty, when, finalOf } from "@/lib/utils";

const TABS = [["summary", "Summary"], ["requirements", "Requirements"], ["documents", "Documents"], ["definition", "Agent definition"],
  ["evalset", "Evaluation set"], ["results", "Evaluation results"], ["optimization", "Optimization log"], ["report", "Final report"], ["log", "Build log"]];

function Live({ name, onDone }) {
  const [job, setJob] = useState(null);
  const [retrying, setRetrying] = useState(false);
  const { refresh } = useRuns();
  usePoll(async () => {
    try {
      const j = await api(`/api/jobs/${name}`);
      setJob(j);
      if (j.done) { forgetRun(name); await refresh(); onDone(); }
    } catch (e) { setJob((x) => ({ ...(x || {}), error: e.message })); }
  }, 2000, !job || (job.running && !job.done));
  const retry = async () => {
    setRetrying(true);
    try { await postJSON(`/api/runs/${name}/retry`, {}); toast.success("Build restarted"); setJob(null); await refresh(); }
    catch (e) { toast.error("Couldn’t restart the build", { description: e.message }); }
    setRetrying(false);
  };
  const p = job?.progress;
  const doneN = p?.stages.filter((s) => s.status === "done" || s.status === "skipped").length || 0;
  return (
    <div className="grid gap-4 p-5 lg:p-6 xl:grid-cols-[420px_minmax(0,1fr)]">
      <Panel>
        <PanelHead title="Pipeline stages" sub={p ? `${doneN}/${p.stages.length} complete` : ""} />
        {p && <div className="px-4 pt-3"><Bar value={doneN / p.stages.length} tone={job?.error ? "bad" : "accent"} /></div>}
        {!job ? <Loading label="Connecting to the build" /> : <StageList progress={p} />}
      </Panel>
      <div className="space-y-4 min-w-0">
        {job?.error && (
          <ErrorNote action={job.retryable && <Button size="sm" variant="danger" onClick={retry} disabled={retrying}><RotateCcw />Retry build</Button>}>
            <div className="font-medium">The build failed.</div><div className="mt-1 font-mono text-xs text-muted whitespace-pre-wrap">{job.error.split("\n").filter(Boolean).slice(-4).join("\n")}</div>
          </ErrorNote>
        )}
        {job?.running && <Note tone="info">Building — this page updates every 2 seconds from the pipeline’s own stage records. You can leave; the build continues on the server.</Note>}
        <Panel>
          <PanelHead title="Factory log" sub={job?.elapsed != null ? `elapsed ${Math.floor(job.elapsed / 60)}m ${job.elapsed % 60}s` : ""} />
          <pre className="max-h-[560px] overflow-auto whitespace-pre-wrap bg-bg/60 px-4 py-3 font-mono text-2xs leading-relaxed text-muted">
            {(job?.log || []).map((l, i) => <div key={i} className={/^\[\d\/7\]/.test(l) ? "text-accent" : /PASS|KEPT|\bOK\b/.test(l) ? "text-ok" : /FAIL|GAP|REVERTED|FAILED|Error/.test(l) ? "text-bad" : ""}>{l || " "}</div>)}
            {!job?.log?.length && "Waiting for the first log line…"}
          </pre>
        </Panel>
      </div>
    </div>
  );
}

export default function BuildDetail() {
  const { name, tab = "summary" } = useParams();
  const nav = useNavigate();
  const { runs } = useRuns();
  const summary = runs?.find((r) => r.name === name);
  const { run, error, loading, reload } = useRun(summary?.complete ? name : null);
  const live = summary && !summary.complete;
  const fin = run && finalOf(run);
  return (
    <>
      <PageHeader title={<span className="flex items-center gap-2"><Link to="/history" className="text-muted hover:text-fg" aria-label="Back to build history"><ArrowLeft className="size-4" /></Link>{pretty(name)}
        <Mono className="text-faint">{summary?.build_id}</Mono>{summary && <StatusBadge status={summary.status} />}{summary?.demo && <Badge tone="data">demo build</Badge>}</span>}
        sub={summary ? `Created ${when(summary.created_at)}${summary.finished_at ? ` · took ${dur(summary.created_at, summary.finished_at)}` : ""} · ${summary.documents ?? "?"} documents · mode: ${summary.mode}` : ""}
        actions={run && <>
          <Button size="sm" asChild><Link to={`/eval/${name}`}><FlaskConical />Evaluation Lab</Link></Button>
          <Button size="sm" asChild><Link to={`/playground/${name}`}><MessagesSquare />Playground</Link></Button>
          <Button size="sm" asChild><a href={exportUrl(name)} download={!STATIC}><Download />{STATIC ? "Artifacts on GitHub" : "Export artifacts"}</a></Button>
        </>} />
      {!runs ? <Loading /> : !summary ? <div className="p-6"><ErrorNote>No build named “{name}”. <Link to="/history" className="underline">Back to Build History</Link></ErrorNote></div>
        : live ? <Live name={name} onDone={reload} />
        : loading ? <Loading label="Loading artifacts" /> : error ? <div className="p-6"><ErrorNote>{error}</ErrorNote></div> : run && (
        <Tabs value={tab} onValueChange={(t) => nav(`/history/${name}/${t}`)}>
          <div className="border-b bg-panel/40 px-5 lg:px-6"><TabsList className="border-0">{TABS.map(([k, l]) => <TabsTrigger key={k} value={k} count={k === "evalset" ? run.evals.length : k === "optimization" ? run.iterations.length - 1 : undefined}>{l}</TabsTrigger>)}</TabsList></div>
          <div className="p-5 lg:p-6">
            <TabsContent value="summary"><SummaryTab run={run} fin={fin} /></TabsContent>
            <TabsContent value="requirements"><RequirementsTab req={run.requirements} /></TabsContent>
            <TabsContent value="documents"><Panel><PanelHead title="Document inventory" sub="click a file to see exactly what was extracted and indexed" /><DocumentInventory build={name} /></Panel></TabsContent>
            <TabsContent value="definition"><DefinitionTab run={run} /></TabsContent>
            <TabsContent value="evalset"><EvalSetTab run={run} /></TabsContent>
            <TabsContent value="results"><ResultsTab run={run} fin={fin} /></TabsContent>
            <TabsContent value="optimization"><OptLogTab run={run} /></TabsContent>
            <TabsContent value="report"><Panel className="p-5"><article className="prose-report max-w-4xl" dangerouslySetInnerHTML={{ __html: marked.parse(run.report_md || "No report.") }} /></Panel></TabsContent>
            <TabsContent value="log"><LogTab lines={run.log} /></TabsContent>
          </div>
        </Tabs>
      )}
    </>
  );
}

function SummaryTab({ run, fin }) {
  const base = run.iterations[0]?.summary;
  const u = run.usage || {};
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
      <div className="space-y-4 min-w-0">
        {run.status_reasons?.length > 0 && <Note><b>Needs review:</b> {run.status_reasons.join("; ")}.</Note>}
        <Panel><PanelHead title="Brief" /><p className="px-4 py-3 text-sm leading-relaxed text-muted">{run.brief}</p></Panel>
        <Panel>
          <PanelHead title="Outcome" />
          <div className="grid grid-cols-2 divide-x divide-border md:grid-cols-4">
            {[["Final score", pct(fin.overall), `${fin.passed}/${fin.total} cases`], ["Held-out", pct(fin.holdout), "never seen by the optimizer"],
              ["Baseline", pct(base.overall), `${Math.round((fin.overall - base.overall) * 100) >= 0 ? "+" : ""}${Math.round((fin.overall - base.overall) * 100)} pts after optimization`],
              ["Judge agreement", pct(run.calibration?.agreement), `${run.calibration?.n || 0} known-answer checks`]].map(([k, v, h]) => (
              <div key={k} className="px-4 py-3"><div className="label-xs">{k}</div><div className="mt-1 text-xl font-semibold num">{v}</div><div className="text-xs text-faint">{h}</div></div>
            ))}
          </div>
        </Panel>
        <Panel>
          <PanelHead title="Results by case type" />
          <div className="space-y-2.5 p-4">{Object.entries(fin.by_type).map(([t, v]) => (
            <div key={t} className="grid grid-cols-[140px_1fr_56px] items-center gap-3 text-sm"><span className="text-muted">{TYPE_LABEL[t]}</span>
              <Bar value={v.rate} tone={v.rate >= 0.8 ? "ok" : v.rate >= 0.6 ? "warn" : "bad"} /><span className="text-right font-mono text-xs">{v.pass}/{v.total}</span></div>
          ))}</div>
        </Panel>
      </div>
      <div className="space-y-4">
        <Panel><PanelHead title="Pipeline stages" /><StageList progress={run.progress} compact /></Panel>
        <Panel><PanelHead title="Run facts" />
          <div className="px-4 py-1"><KV rows={[["Build ID", run.build_id], ["Generator", run.meta?.generator || "—"], ["Judge", run.meta?.judge || "—"],
            ["Model calls", u.calls ?? "—"], ["Tokens", u.total_tokens?.toLocaleString() ?? "—"], ["Wall clock", u.seconds ? `${Math.round(u.seconds / 60)} min` : "—"],
            ["JSON repairs", u.json_failures_recovered ?? "—"], ["Requirements", run.requirements?.approved_by || "auto"]]} /></div>
        </Panel>
      </div>
    </div>
  );
}

export function RequirementsTab({ req }) {
  if (!req) return <Empty title="No requirements recorded" />;
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Panel>
        <PanelHead title="Requirements document" sub={`approved by: ${req.approved_by}`} />
        <div className="space-y-4 p-4 text-sm">
          <div><div className="label-xs mb-1">Scope</div>{req.scope}</div>
          <div className="grid grid-cols-2 gap-4"><div><div className="label-xs mb-1">Audience</div>{req.audience}</div><div><div className="label-xs mb-1">Tone</div>{req.tone}</div></div>
          <div><div className="label-xs mb-1.5">Must answer</div><div className="flex flex-wrap gap-1">{req.must_answer_topics.map((t) => <Badge key={t} tone="ok">{t}</Badge>)}</div></div>
          <div><div className="label-xs mb-1.5">Must refuse</div><div className="flex flex-wrap gap-1">{req.must_refuse_topics.map((t) => <Badge key={t} tone={t.includes("not covered") ? "bad" : "muted"}>{t}</Badge>)}</div></div>
          {req.clarifications?.length > 0 && <div><div className="label-xs mb-1.5">Clarifying questions</div>
            <ul className="divide-y divide-border/70 rounded border">{req.clarifications.map((c, i) => (
              <li key={i} className="px-3 py-2"><div>{c.question}</div><div className="mt-0.5 text-xs text-muted">
                {c.source === "open" ? <Badge tone="warn">left open by requester</Badge> : <><Badge tone={c.source === "user" ? "info" : "muted"}>{c.source === "user" ? "requester" : "factory default"}</Badge> {c.answer}</>}</div></li>
            ))}</ul></div>}
          {req.assumptions?.length > 0 && <Note tone="muted"><b>{req.assumptions.length} assumption(s)</b> were made without the requester (unattended build); they are listed with each question above.</Note>}
        </div>
      </Panel>
      <Panel>
        <PanelHead title="Groundability" sub="requested topics vs. the documents" />
        <Table>
          <THead><tr><TH>Topic</TH><TH>Verdict</TH><TH>Evidence</TH></tr></THead>
          <TBody>{(req.groundability || []).map((v) => (
            <TR key={v.topic} className={v.status === "unsupported" ? "bg-bad/5" : ""}><TD className="font-medium">{v.topic}</TD>
              <TD><Badge tone={v.status === "supported" ? "ok" : v.status === "partial" ? "warn" : "bad"}>{v.status === "unsupported" ? "Unsupported → refuse" : v.status}</Badge><div className="mt-1 font-mono text-2xs text-faint">relevance {v.relevance.toFixed(2)}</div></TD>
              <TD className="text-xs text-muted">{v.evidence ? <>“{v.evidence.slice(0, 200)}” <Mono className="text-faint">{v.evidence_source}</Mono></> : v.reason}</TD></TR>
          ))}</TBody>
        </Table>
      </Panel>
    </div>
  );
}

function DefinitionTab({ run }) {
  const a = run.agent;
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
      <Panel>
        <PanelHead title="System prompt" sub={`v${a.version}`} actions={<Button size="sm" asChild><Link to={`/config/${run.name}`}><SlidersHorizontal />Open in Agent Configurations</Link></Button>} />
        <div className="divide-y divide-border/70">{Object.entries(a.prompt_sections).map(([k, v]) => (
          <div key={k} className="px-4 py-3"><div className="mb-1 font-mono text-2xs uppercase tracking-wider text-accent">§ {k}</div><pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-muted">{v}</pre></div>
        ))}</div>
      </Panel>
      <div className="space-y-4">
        <Panel><PanelHead title="Retrieval" /><div className="px-4 py-1"><KV rows={Object.entries(a.retrieval).map(([k, v]) => [k.replace(/_/g, " "), String(v)])} /></div></Panel>
        <Panel><PanelHead title="Tools" /><div className="flex flex-wrap gap-1.5 p-4">{a.tools.length ? a.tools.map((t) => <Badge key={t} tone="accent">{TOOL_LABEL[t] || t}</Badge>) : <span className="text-sm text-muted">None attached</span>}</div></Panel>
        <Panel><PanelHead title="Version history" /><ol className="space-y-1 p-4 text-xs text-muted">{a.changelog.map((c, i) => <li key={i} className={c.startsWith("(reverted") ? "text-faint line-through decoration-faint/50" : ""}>{c}</li>)}</ol></Panel>
      </div>
    </div>
  );
}

function EvalSetTab({ run }) {
  const [q, setQ] = useState("");
  const s = run.eval_stats || {};
  const rows = run.evals.filter((c) => !q || `${c.id} ${c.question} ${c.key_facts.join(" ")}`.toLowerCase().includes(q.toLowerCase()));
  const prov = [["Attempts", s.generated], ["Key fact not in its source", s.dropped_unverifiable_facts], ["Second model couldn’t reproduce", s.dropped_roundtrip_failed],
    ["Answer not unique in corpus", s.dropped_not_unique_in_corpus], ["“Out of scope” but answerable", s.dropped_oos_actually_answerable], ["Duplicate", s.dropped_duplicate], ["Garbled", s.dropped_garbled], ["Accepted", s.final]].filter(([, v]) => v != null);
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
      <Panel>
        <PanelHead title="Generated evaluation set" sub="written by the factory from the documents — none hand-written"
          actions={<div className="relative"><Search className="pointer-events-none absolute left-2 top-1.5 size-3.5 text-faint" /><Input aria-label="Search cases" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="h-7 w-48 pl-7 text-xs" /></div>} />
        <Table>
          <THead><tr><TH>ID</TH><TH>Type</TH><TH>Split</TH><TH>Question</TH><TH>Expected</TH></tr></THead>
          <TBody>{rows.map((c) => (
            <TR key={c.id}><TD className="font-mono text-xs">{c.id}</TD><TD className="whitespace-nowrap text-xs">{TYPE_LABEL[c.type]}</TD>
              <TD><Badge tone={c.split === "holdout" ? "data" : "muted"}>{c.split === "holdout" ? "held-out" : "dev"}</Badge></TD>
              <TD className="text-sm">{c.question}</TD>
              <TD className="text-xs text-muted">{c.should_refuse ? <Badge tone="warn">must refuse</Badge> : <>{c.key_facts.map((f) => <div key={f}>· {f}</div>)}<Mono className="text-faint">{c.expected_sources.join(", ")}</Mono></>}</TD></TR>
          ))}</TBody>
        </Table>
      </Panel>
      <Panel className="h-fit">
        <PanelHead title="Provenance" sub="how cases were filtered" />
        <div className="px-4 py-1"><KV rows={prov} /></div>
        <p className="px-4 py-3 text-xs text-faint">Generation prompts are committed in <a className="text-data hover:underline" href="https://github.com/S-Harshni/forgeai/tree/main/prompts" target="_blank" rel="noopener">prompts/evalgen_*.txt</a>.</p>
      </Panel>
    </div>
  );
}

function ResultsTab({ run, fin }) {
  return (
    <Panel>
      <PanelHead title="Evaluation results" sub={`final run · ${fin.passed}/${fin.total} passed`} actions={<Button size="sm" variant="primary" asChild><Link to={`/eval/${run.name}`}><FlaskConical />Inspect in Evaluation Lab</Link></Button>} />
      <Table>
        <THead><tr><TH>Case</TH><TH>Question</TH><TH>Result</TH><TH>Reason</TH></tr></THead>
        <TBody>{run.transcripts.map((t) => (
          <TR key={t.case}><TD className="font-mono text-xs">{t.case}</TD><TD className="text-sm">{t.question}</TD>
            <TD><Badge tone={t.verdict.passed ? "ok" : "bad"}>{t.verdict.passed ? "Pass" : CAT_LABEL[t.verdict.category]}</Badge></TD>
            <TD className="text-xs text-muted">{t.verdict.reason}</TD></TR>
        ))}</TBody>
      </Table>
    </Panel>
  );
}

function OptLogTab({ run }) {
  const its = run.iterations;
  return (
    <Panel>
      <PanelHead title="Optimization log" sub="max 3 iterations · only dev cases decide" actions={<Button size="sm" asChild><Link to={`/trace/${run.name}`}><GitCompareArrows />Open trace</Link></Button>} />
      <Table>
        <THead><tr><TH>Iter.</TH><TH>Category</TH><TH>Change</TH><TH className="text-right">Dev before → after</TH><TH className="text-right">Held-out</TH><TH>Decision</TH></tr></THead>
        <TBody>{its.map((it) => it.iteration === 0 ? (
          <TR key={0}><TD className="font-mono">0</TD><TD className="text-muted">—</TD><TD className="text-muted">Baseline — agent as first generated</TD><TD className="text-right font-mono text-xs">{pct(it.summary.dev)}</TD><TD className="text-right font-mono text-xs">{pct(it.summary.holdout)}</TD><TD /></TR>
        ) : (
          <TR key={it.iteration}><TD className="font-mono">{it.iteration}</TD><TD><Badge tone="muted">{CAT_LABEL[it.category]}</Badge></TD><TD className="text-sm">{it.change}<div className="text-xs text-faint">{it.why}</div></TD>
            <TD className="text-right font-mono text-xs">{pct(it.score_before.dev)} → {pct(it.score_after.dev)}</TD><TD className="text-right font-mono text-xs">{pct(it.score_before.holdout)} → {pct(it.score_after.holdout)}</TD>
            <TD><Badge tone={it.kept ? "ok" : "bad"}>{it.kept ? "kept" : "reverted"}</Badge></TD></TR>
        ))}</TBody>
      </Table>
    </Panel>
  );
}

function LogTab({ lines }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => (lines || []).map((l, i) => [i + 1, l]).filter(([, l]) => !q || l.toLowerCase().includes(q.toLowerCase())), [lines, q]);
  return (
    <Panel>
      <PanelHead title="Build log" sub={`${lines?.length || 0} lines`} actions={<Input aria-label="Filter log" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter (e.g. FAIL, GAP)" className="h-7 w-56 text-xs" />} />
      <pre className="max-h-[70vh] overflow-auto bg-bg/60 py-2 font-mono text-2xs leading-relaxed">
        {shown.map(([n, l]) => <div key={n} className="flex gap-3 px-4 hover:bg-hover/40"><span className="w-8 shrink-0 select-none text-right text-faint">{n}</span>
          <span className={/^\[\d\/7\]/.test(l) ? "text-accent" : /PASS|KEPT|\bOK\b/.test(l) ? "text-ok" : /FAIL|GAP|REVERTED/.test(l) ? "text-bad" : "text-muted"}>{l || " "}</span></div>)}
      </pre>
    </Panel>
  );
}
