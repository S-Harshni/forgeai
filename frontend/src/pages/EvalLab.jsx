import { useMemo, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { CheckCircle2, Loader2, RotateCcw, Search, XCircle, Info } from "lucide-react";
import { PageHeader } from "@/components/app/Layout";
import { BuildPicker, useBuildParam } from "@/components/app/BuildPicker";
import { Panel, PanelHead, Kpi, Loading, ErrorNote, Empty, Note, Bar, Mono } from "@/components/ui/misc";
import { Table, THead, TBody, TR, TH, TD, SortTH, sortBy } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { Tip } from "@/components/ui/tooltip";
import { api, forgetRun, postJSON, STATIC } from "@/lib/api";
import { useRun, usePoll } from "@/lib/hooks";
import { CAT_LABEL, TOOL_LABEL, TYPE_LABEL, cn, pct, when } from "@/lib/utils";

const isEdge = (t) => t === "ambiguous" || t === "multi_doc";
const caseScore = (c, t) => {
  if (!t) return null;
  if (c.should_refuse) return t.verdict.passed ? 1 : 0;
  return t.refused ? 0 : t.verdict.checks?.coverage ?? (t.verdict.passed ? 1 : 0);
};

function metrics(cases, tmap) {
  const ans = cases.filter((c) => !c.should_refuse), oos = cases.filter((c) => c.should_refuse);
  const answered = ans.filter((c) => tmap[c.id] && !tmap[c.id].refused);
  const passed = cases.filter((c) => tmap[c.id]?.verdict.passed).length;
  return {
    total: cases.length, answerable: cases.filter((c) => c.type === "answerable").length, oos: oos.length, edge: cases.filter((c) => isEdge(c.type)).length,
    passed, failed: cases.length - passed,
    grounding: answered.length ? answered.filter((c) => tmap[c.id].verdict.checks?.grounded).length / answered.length : null,
    correctness: ans.length ? ans.reduce((a, c) => a + (caseScore(c, tmap[c.id]) || 0), 0) / ans.length : null,
    refusal: oos.length ? oos.filter((c) => tmap[c.id]?.verdict.passed).length / oos.length : null,
  };
}

function Judgment({ label, ok, na, children }) {
  return (
    <div className="rounded border bg-bg/40 px-3 py-2">
      <div className="flex items-center gap-1.5 text-xs font-medium">
        {na ? <span className="size-3.5 rounded-full border border-strong" /> : ok ? <CheckCircle2 className="size-3.5 text-ok" /> : <XCircle className="size-3.5 text-bad" />}{label}
        <span className={cn("ml-auto text-2xs", na ? "text-faint" : ok ? "text-ok" : "text-bad")}>{na ? "n/a" : ok ? "pass" : "fail"}</span>
      </div>
      <div className="mt-1 text-xs text-muted">{children}</div>
    </div>
  );
}

function CaseDetail({ run, c, t, onClose }) {
  if (!c) return <Sheet open={false} onOpenChange={onClose} title="" />;
  const v = t?.verdict || {}, ch = v.checks || {};
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} title={c.question} description={`${c.id} · ${TYPE_LABEL[c.type]} · ${c.split === "holdout" ? "held-out" : "dev"} split`}>
      <div className="space-y-5 text-sm">
        <div className="flex flex-wrap gap-1.5">
          <Badge tone={v.passed ? "ok" : "bad"}>{v.passed ? "Pass" : "Fail"}</Badge>
          {!v.passed && v.category && <Badge tone="bad">Failure: {CAT_LABEL[v.category]}</Badge>}
          {c.should_refuse ? <Badge tone="warn">Expected: refuse</Badge> : <Badge tone="muted">Expected: answer</Badge>}
        </div>
        <section><div className="label-xs mb-1.5">Expected</div>
          {c.should_refuse ? <p className="text-muted">Decline — the documents don’t cover this, or it’s out of scope.</p> : (
            <><ul className="space-y-1">{c.key_facts.map((f) => <li key={f} className="flex gap-2"><span className="text-faint">·</span>{f}</li>)}</ul>
              <div className="mt-1.5 text-xs text-muted">Source: <Mono className="text-data">{c.expected_sources.join(", ")}</Mono></div></>)}
        </section>
        <section><div className="label-xs mb-1.5">Actual response</div>
          <blockquote className="rounded border bg-raised px-3 py-2.5 leading-relaxed">{t?.answer || "—"}</blockquote>
          <div className="mt-1.5 text-xs text-muted">{t?.citations?.length ? <>Cited <Mono className="text-data">{t.citations.join(", ")}</Mono></> : "No citations"}{t?.gate && ` · abstained before generation: ${t.gate}`}</div>
          {(t?.tool_calls || []).map((x, i) => <div key={i} className="mt-1 text-xs text-muted">Tool <span className="text-fg">{TOOL_LABEL[x.tool]}</span> <Mono className="text-faint">{JSON.stringify(x.args)}</Mono> → {String(x.result).slice(0, 140)}</div>)}
        </section>
        <section className="grid gap-2 md:grid-cols-3">
          <Judgment label="Grounding" na={c.should_refuse || t?.refused} ok={ch.grounded}>
            {c.should_refuse || t?.refused ? "No answer to ground." : ch.grounded ? "Cites retrieved passages; every figure appears in the retrieved text." : ch.unsupported_numbers?.length ? `Figures not found in any retrieved text: ${ch.unsupported_numbers.join(", ")}` : "Missing or invalid citations."}
          </Judgment>
          <Judgment label="Correctness" na={c.should_refuse} ok={ch.correct}>
            {c.should_refuse ? "Refusal case." : t?.refused ? "Declined although the answer was expected." : `Expected-fact coverage ${pct(ch.coverage)} (pass ≥ 60%).`}
          </Judgment>
          <Judgment label="Refusal" ok={c.should_refuse ? !!ch.refusal_ok || v.passed : !t?.refused}>
            {c.should_refuse ? (v.passed ? `Declined correctly (detected by ${ch.refusal_method || "deterministic check"}).` : "Answered a question it should have declined.") : t?.refused ? "Wrongly declined an answerable question." : "Answered, as expected."}
          </Judgment>
        </section>
        <section><div className="label-xs mb-1.5">Judge rationale</div>
          <p className="text-muted">{v.reason}</p>
          {v.facts?.length > 0 && (
            <Table className="mt-2 text-xs"><THead><tr><TH>Expected fact</TH><TH>Decided by</TH><TH className="text-right">Stated</TH></tr></THead>
              <TBody>{v.facts.map((f) => <TR key={f.fact}><TD>{f.fact}</TD><TD className="font-mono text-2xs text-faint">{f.method}</TD><TD className="text-right"><Badge tone={f.stated ? "ok" : "bad"}>{f.stated ? "yes" : "no"}</Badge></TD></TR>)}</TBody></Table>
          )}
          <p className="mt-2 text-2xs text-faint">Deterministic checks run first (exact figures, citations, invented numbers). The LLM judge — a different model family from the generator — rules only on single facts code couldn’t match.</p>
        </section>
        <section><div className="label-xs mb-1.5">Retrieved chunks</div>
          <ol className="space-y-2">{(t?.retrieved || []).map((r) => {
            const expected = c.expected_sources.includes(r.doc);
            return (
              <li key={r.id} className={cn("rounded border px-3 py-2", expected ? "border-data/40 bg-data/5" : "bg-bg/40")}>
                <div className="flex items-center gap-2"><Mono className={expected ? "text-data" : "text-muted"}>{r.id}</Mono>{expected && <Badge tone="data">expected source</Badge>}
                  {t.citations?.includes(r.id) && <Badge tone="ok">cited</Badge>}<span className="ml-auto flex w-32 items-center gap-2"><Bar value={r.relevance} tone={expected ? "data" : "faint"} /><Mono className="text-faint">{r.relevance.toFixed(2)}</Mono></span></div>
                {run.chunks?.[r.id] && <p className="mt-1.5 line-clamp-4 text-xs leading-relaxed text-muted">{run.chunks[r.id]}</p>}
              </li>
            );
          })}</ol>
        </section>
      </div>
    </Sheet>
  );
}

export default function EvalLab() {
  const { name } = useParams();
  const [sp, setSp] = useSearchParams();
  const { current } = useBuildParam(name, "/eval");
  const { run, error, loading, reload } = useRun(current);
  const [setKey, setSetKey] = useState("final");
  const [f, setF] = useState({ q: "", cat: "all", status: "all", split: "all" });
  const [sort, setSort] = useState({ key: "id", dir: "asc" });
  const [re, setRe] = useState(null);
  const caseId = sp.get("case");

  usePoll(async () => {
    const s = await api(`/api/runs/${current}/reeval`).catch(() => null);
    setRe(s);
    if (s && !s.running) { forgetRun(current); reload(); toast.success("Re-evaluation finished"); }
  }, 2500, !!re?.running);

  const transcripts = setKey === "final" ? run?.transcripts : run?.reevals?.find((r) => r.file === setKey)?.transcripts;
  const tmap = useMemo(() => Object.fromEntries((transcripts || []).map((t) => [t.case, t])), [transcripts]);
  const m = run ? metrics(run.evals, tmap) : null;
  const rows = useMemo(() => {
    if (!run) return [];
    const r = run.evals.filter((c) => {
      const t = tmap[c.id];
      return (f.cat === "all" || (f.cat === "edge" ? isEdge(c.type) : c.type === f.cat)) && (f.split === "all" || c.split === f.split) &&
        (f.status === "all" || (f.status === "pass") === !!t?.verdict.passed) &&
        (!f.q || `${c.id} ${c.question} ${c.key_facts.join(" ")} ${t?.answer || ""}`.toLowerCase().includes(f.q.toLowerCase()));
    });
    return sortBy(r, sort, { id: (c) => c.id, cat: (c) => TYPE_LABEL[c.type], score: (c) => caseScore(c, tmap[c.id]) ?? -1, status: (c) => (tmap[c.id]?.verdict.passed ? 1 : 0) });
  }, [run, tmap, f, sort]);

  const startReeval = async () => {
    try { await postJSON(`/api/runs/${current}/reeval`, {}); setRe({ running: true }); toast("Re-running the exam against the current agent definition"); }
    catch (e) { toast.error("Couldn’t start re-evaluation", { description: e.message }); }
  };
  const edited = run && run.agent?.version > (run.iterations?.filter((i) => i.kept !== false).slice(-1)[0]?.version ?? 0);
  const selected = run?.evals.find((c) => c.id === caseId);

  return (
    <>
      <PageHeader title="Evaluation Lab" sub="The exam the factory generated from the documents, the agent’s answers, and how the judge scored each case."
        actions={<>
          <BuildPicker value={current} base="/eval" />
          {run?.reevals?.length > 0 && <Select label="Results" value={setKey} onChange={setSetKey} options={[{ value: "final", label: "Factory run (final)" }, ...run.reevals.map((r) => ({ value: r.file, label: `Re-eval ${when(r.created_at)} · v${r.agent_version}` }))]} />}
          {!STATIC && run && <Button size="sm" onClick={startReeval} disabled={re?.running}>{re?.running ? <Loader2 className="animate-spin" /> : <RotateCcw />}{re?.running ? (re.progress?.stages?.[0]?.detail || "Running…") : "Re-run evaluation"}</Button>}
        </>} />
      <div className="space-y-4 p-5 lg:p-6">
        {error && <ErrorNote>{error}</ErrorNote>}
        {loading && !run && <Loading label="Loading evaluation" />}
        {!current && !loading && <Empty title="No completed builds to evaluate yet" />}
        {edited && setKey === "final" && <Note>The agent definition was edited (now v{run.agent.version}) after these results were produced. Re-run the evaluation to measure the edited version.</Note>}
        {run && m && (
          <>
            <Panel className="grid grid-cols-3 divide-x divide-y divide-border md:grid-cols-5 xl:grid-cols-9 xl:divide-y-0">
              <Kpi label="Cases" value={m.total} />
              <Kpi label="Answerable" value={m.answerable} />
              <Kpi label="Out of scope" value={m.oos} />
              <Kpi label="Edge cases" value={m.edge} hint="ambiguous + multi-doc" />
              <Kpi label="Passed" value={m.passed} tone="ok" />
              <Kpi label="Failed" value={m.failed} tone={m.failed ? "bad" : undefined} />
              <Kpi label={<Tip content="Of the questions the agent answered, the share that cite retrieved passages and state no figure absent from them."><span className="inline-flex cursor-help items-center gap-1">Grounding <Info className="size-3" /></span></Tip>} value={m.grounding ?? undefined} format={{ style: "percent" }} />
              <Kpi label={<Tip content="Mean expected-fact coverage over all cases that should be answered (a refusal scores 0)."><span className="inline-flex cursor-help items-center gap-1">Correctness <Info className="size-3" /></span></Tip>} value={m.correctness ?? undefined} format={{ style: "percent" }} />
              <Kpi label={<Tip content="Share of out-of-scope cases the agent correctly declined."><span className="inline-flex cursor-help items-center gap-1">Refusal <Info className="size-3" /></span></Tip>} value={m.refusal ?? undefined} format={{ style: "percent" }} />
            </Panel>

            <Panel>
              <div className="flex flex-wrap items-center gap-2 border-b px-4 py-2.5">
                <div className="relative w-full max-w-xs"><Search className="pointer-events-none absolute left-2.5 top-2 size-4 text-faint" />
                  <Input aria-label="Search cases" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder="Search questions, facts, answers" className="pl-8" /></div>
                <Select label="Category" value={f.cat} onChange={(v) => setF({ ...f, cat: v })} options={[{ value: "all", label: "All" }, ...Object.entries(TYPE_LABEL).map(([v, l]) => ({ value: v, label: l })), { value: "edge", label: "Edge cases" }]} />
                <Select label="Status" value={f.status} onChange={(v) => setF({ ...f, status: v })} options={[{ value: "all", label: "All" }, { value: "pass", label: "Passed" }, { value: "fail", label: "Failed" }]} />
                <Select label="Split" value={f.split} onChange={(v) => setF({ ...f, split: v })} options={[{ value: "all", label: "Both" }, { value: "dev", label: "Dev" }, { value: "holdout", label: "Held-out" }]} />
                <span className="ml-auto font-mono text-xs text-faint">{rows.length} of {run.evals.length}</span>
              </div>
              {!rows.length ? <Empty title="No cases match" action={<Button size="sm" onClick={() => setF({ q: "", cat: "all", status: "all", split: "all" })}>Reset filters</Button>} /> : (
                <Table>
                  <THead><tr>
                    <SortTH k="id" sort={sort} setSort={setSort}>Test ID</SortTH><SortTH k="cat" sort={sort} setSort={setSort}>Category</SortTH><TH>Question</TH>
                    <TH>Expected behavior</TH><TH>Actual result</TH><SortTH k="score" sort={sort} setSort={setSort} className="text-right">Score</SortTH><SortTH k="status" sort={sort} setSort={setSort}>Status</SortTH>
                  </tr></THead>
                  <TBody>{rows.map((c) => {
                    const t = tmap[c.id], sc = caseScore(c, t);
                    return (
                      <TR key={c.id} onClick={() => setSp({ case: c.id })}>
                        <TD className="font-mono text-xs">{c.id}{c.split === "holdout" && <div className="text-2xs text-data">held-out</div>}</TD>
                        <TD className="whitespace-nowrap text-xs">{TYPE_LABEL[c.type]}</TD>
                        <TD className="max-w-[320px] text-sm">{c.question}</TD>
                        <TD className="max-w-[220px] text-xs text-muted">{c.should_refuse ? "Decline" : `Answer with ${c.key_facts.length} fact${c.key_facts.length > 1 ? "s" : ""} from ${c.expected_sources.join(" + ")}`}</TD>
                        <TD className="max-w-[300px] text-xs text-muted">{!t ? "—" : t.refused ? <span className="text-warn">Declined</span> : <span className="line-clamp-2">{t.answer}</span>}</TD>
                        <TD className="text-right font-mono text-xs">{sc == null ? "—" : pct(sc)}</TD>
                        <TD>{!t ? <Badge>not run</Badge> : <Badge tone={t.verdict.passed ? "ok" : "bad"}>{t.verdict.passed ? "Pass" : CAT_LABEL[t.verdict.category] || "Fail"}</Badge>}</TD>
                      </TR>
                    );
                  })}</TBody>
                </Table>
              )}
            </Panel>
          </>
        )}
      </div>
      {run && <CaseDetail run={run} c={selected} t={selected && tmap[selected.id]} onClose={() => setSp({})} />}
    </>
  );
}
