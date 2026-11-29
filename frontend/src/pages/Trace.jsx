import { useParams } from "react-router-dom";
import { ArrowRight, Minus, TrendingDown, TrendingUp } from "lucide-react";
import { PageHeader } from "@/components/app/Layout";
import { BuildPicker, useBuildParam } from "@/components/app/BuildPicker";
import IterationChart from "@/components/app/IterationChart";
import { Panel, PanelHead, Loading, ErrorNote, Note, Mono } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { useRun } from "@/lib/hooks";
import { CAT_LABEL, cn, pct } from "@/lib/utils";

const FIX = {
  retrieval_miss: "Adjust retrieval (gate, top-k, query expansion, chunking)",
  prompt_defect: "Patch the relevant prompt instruction (format, completeness, citations)",
  hallucination: "Tighten grounding / refusal instructions and evidence constraints",
  wrong_refusal: "Relax refusal logic or the abstain gate",
};

function Delta({ a, b }) {
  const d = Math.round(((b ?? 0) - (a ?? 0)) * 100);
  const I = d > 0 ? TrendingUp : d < 0 ? TrendingDown : Minus;
  return <span className={cn("inline-flex items-center gap-1 font-mono text-xs", d > 0 ? "text-ok" : d < 0 ? "text-bad" : "text-faint")}><I className="size-3.5" />{d > 0 ? "+" : ""}{d} pts</span>;
}

function Diff({ diff, change }) {
  if (!diff) return <p className="text-sm text-muted">{change}</p>;
  if (!diff.length) return <p className="text-sm text-muted">No definition change recorded.</p>;
  return (
    <div className="space-y-2">
      {diff.map((d, i) => (
        <div key={i} className="overflow-hidden rounded border">
          <div className="border-b bg-raised px-3 py-1 font-mono text-2xs uppercase tracking-wider text-faint">{d.area}</div>
          {"before" in d ? (
            <div className="flex items-center gap-2 px-3 py-1.5 font-mono text-xs"><span className="text-bad line-through">{String(d.before)}</span><ArrowRight className="size-3 text-faint" /><span className="text-ok">{String(d.after)}</span></div>
          ) : (
            <div className="font-mono text-xs">{d.removed.map((l, k) => <div key={`r${k}`} className="whitespace-pre-wrap bg-bad/10 px-3 py-0.5 text-bad">− {l}</div>)}
              {d.added.map((l, k) => <div key={`a${k}`} className="whitespace-pre-wrap bg-ok/10 px-3 py-0.5 text-ok">+ {l}</div>)}</div>
          )}
        </div>
      ))}
    </div>
  );
}

export default function Trace() {
  const { name } = useParams();
  const { current } = useBuildParam(name, "/trace");
  const { run, error, loading } = useRun(current);
  const its = run?.iterations || [];
  const stop = run?.report_md?.match(/stop reason: ([^.\n]+)/)?.[1];
  return (
    <>
      <PageHeader title="Optimization Trace" sub="Critic–optimizer loop: run the exam → classify each failure → apply one targeted patch → re-run. At most 3 iterations; a patch is kept only if the dev score improves."
        actions={<BuildPicker value={current} base="/trace" />} />
      <div className="space-y-4 p-5 lg:p-6">
        {error && <ErrorNote>{error}</ErrorNote>}
        {loading && !run && <Loading />}
        {run && (
          <>
            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
              <Panel><PanelHead title="Score per iteration" sub="hover a column for exact values" /><div className="p-4"><IterationChart iterations={its} /></div></Panel>
              <Panel><PanelHead title="Loop summary" />
                <div className="space-y-3 p-4 text-sm">
                  <div className="flex justify-between"><span className="text-muted">Iterations run</span><span className="font-mono">{its.length - 1} / {run.meta?.max_iters ?? 3}</span></div>
                  <div className="flex justify-between"><span className="text-muted">Patches kept</span><span className="font-mono">{its.filter((i) => i.iteration && i.kept).length}</span></div>
                  <div className="flex justify-between"><span className="text-muted">Patches reverted</span><span className="font-mono">{its.filter((i) => i.kept === false).length}</span></div>
                  <div className="flex justify-between"><span className="text-muted">Dev score</span><span className="font-mono">{pct(its[0]?.summary.dev)} → {pct(its.filter((i) => i.kept !== false).slice(-1)[0]?.summary.dev)}</span></div>
                  {stop && <Note tone="muted">Stopped: {stop}.</Note>}
                  <p className="text-xs text-faint">Held-out cases are scored every iteration but never influence a decision, so the held-out line is an honest estimate.</p>
                </div>
              </Panel>
            </div>

            <div className="space-y-3">
              {its.map((it) => it.iteration === 0 ? (
                <Panel key={0}>
                  <PanelHead title="Baseline" sub="the agent exactly as first generated" actions={<Mono className="text-muted">{it.summary.passed}/{it.summary.total} passed · dev {pct(it.summary.dev)} · held-out {pct(it.summary.holdout)}</Mono>} />
                  <div className="flex flex-wrap gap-1.5 p-4">
                    {Object.entries(it.summary.failures).filter(([, n]) => n).map(([k, n]) => <Badge key={k} tone="bad">{CAT_LABEL[k]} ×{n}</Badge>)}
                    {!Object.values(it.summary.failures).some(Boolean) && <span className="text-sm text-muted">No failures.</span>}
                    {it.failures_after?.length > 0 && <div className="basis-full mt-1 text-xs text-muted">Failing cases: {it.failures_after.map((f) => <Mono key={f.case} className="mr-2">{f.case}<span className="text-faint">({f.split})</span></Mono>)}</div>}
                  </div>
                </Panel>
              ) : (
                <Panel key={it.iteration} className={cn(!it.kept && "border-bad/25")}>
                  <PanelHead title={`Iteration ${it.iteration}`} sub={`v${it.version}`}
                    actions={<><Delta a={it.score_before.dev} b={it.score_after.dev} /><Badge tone={it.kept ? "ok" : "bad"}>{it.kept ? "Kept" : "Reverted"}</Badge></>} />
                  <div className="grid gap-4 p-4 lg:grid-cols-[260px_minmax(0,1fr)_220px]">
                    <div className="space-y-3">
                      <div><div className="label-xs mb-1">Score before</div><Mono>overall {pct(it.score_before.overall)} · dev {pct(it.score_before.dev)} · held-out {pct(it.score_before.holdout)}</Mono></div>
                      <div><div className="label-xs mb-1">Diagnosis</div>
                        <div className="flex flex-wrap gap-1">{Object.entries(it.diagnosis || { [it.category]: it.targeted_cases.length }).map(([k, n]) => <Badge key={k} tone={k === it.category ? "bad" : "muted"}>{CAT_LABEL[k]} ×{n}</Badge>)}</div>
                        <p className="mt-1.5 text-xs text-muted">{it.why}. Targeted: <Mono>{it.targeted_cases.join(", ") || "—"}</Mono></p></div>
                      {it.failures_before && <div><div className="label-xs mb-1">Failed cases before</div><div className="flex flex-wrap gap-1">{it.failures_before.map((f) => <Mono key={f.case} className="rounded border px-1 text-2xs" title={`${CAT_LABEL[f.category]} · ${f.reason}`}>{f.case}</Mono>)}</div></div>}
                    </div>
                    <div className="min-w-0"><div className="label-xs mb-1.5">Targeted change — {FIX[it.category]}</div><p className="mb-2 text-sm">{it.change}</p><Diff diff={it.diff} change={it.change} /></div>
                    <div className="space-y-3">
                      <div><div className="label-xs mb-1">Score after</div><Mono>overall {pct(it.score_after.overall)} · dev {pct(it.score_after.dev)} · held-out {pct(it.score_after.holdout)}</Mono></div>
                      <div><div className="label-xs mb-1">Effect</div>
                        <p className="text-xs text-muted">{it.fixed_cases.length ? <span className="text-ok">Fixed {it.fixed_cases.join(", ")}. </span> : "Fixed nothing. "}{it.newly_broken_cases.length ? <span className="text-bad">Broke {it.newly_broken_cases.join(", ")}.</span> : "Broke nothing."}</p></div>
                      <p className="text-xs text-faint">{it.kept ? "Dev score improved, so the patch was kept." : "Dev score did not improve, so the patch was reverted; the next iteration started from the last kept version."}</p>
                    </div>
                  </div>
                </Panel>
              ))}
            </div>
            {its.length === 1 && <Note tone="muted">No optimization iterations ran for this build{stop ? ` — ${stop}` : ""}.</Note>}
          </>
        )}
      </div>
    </>
  );
}
