import { Link, useNavigate } from "react-router-dom";
import { Plus, Activity, Info, CheckCircle2, XCircle, MinusCircle } from "lucide-react";
import { PageHeader } from "@/components/app/Layout";
import { Panel, PanelHead, Kpi, Loading, ErrorNote, Empty } from "@/components/ui/misc";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tip } from "@/components/ui/tooltip";
import { useApi } from "@/lib/hooks";
import { useRuns } from "@/lib/runs";
import { ago, pct, pretty, when } from "@/lib/utils";

export default function Overview() {
  const { runs, error: runsErr } = useRuns();
  const { data, error, loading } = useApi("/api/overview", [runs?.length, runs?.filter((r) => r.status === "running").length]);
  const nav = useNavigate();
  const k = data?.kpis;
  return (
    <>
      <PageHeader title="Factory Overview" sub="Every build the factory has run, its evaluation outcome, and what the pipeline did most recently."
        actions={<Button variant="primary" asChild><Link to="/new"><Plus />New agent build</Link></Button>} />
      <div className="space-y-4 p-5 lg:p-6">
        {(error || runsErr) && <ErrorNote>{error || runsErr}</ErrorNote>}
        <Panel className="grid grid-cols-2 divide-x divide-y divide-border sm:grid-cols-3 xl:grid-cols-6 xl:divide-y-0">
          <Kpi label="Total builds" value={k?.total ?? (loading ? "…" : 0)} hint={k?.running ? `${k.running} running now` : "all recorded builds"} />
          <Kpi label="Ready" value={k?.ready} tone="ok" hint="passed review rules" />
          <Kpi label="Needs review" value={k?.needs_review} tone={k?.needs_review ? "warn" : undefined}
            hint={<Tip content={<div><div className="mb-1 font-medium">A build needs review when:</div>{data?.review_rules?.map((r) => <div key={r}>· {r}</div>)}</div>}>
              <span className="inline-flex cursor-help items-center gap-1 underline decoration-dotted underline-offset-2"><Info className="size-3" />review rules</span></Tip>} />
          <Kpi label="Failed" value={k?.failed} tone={k?.failed ? "bad" : undefined} hint="stopped with an error" />
          <Kpi label="Avg. eval score" value={k?.avg_score ?? undefined} format={{ style: "percent", maximumFractionDigits: 0 }} hint="final score, completed builds" />
          <Kpi label="Avg. iterations" value={k?.avg_iterations ?? undefined} format={{ maximumFractionDigits: 1 }} hint="optimization iterations per build (max 3)" />
        </Panel>

        <div className="grid gap-4 2xl:grid-cols-[minmax(0,1fr)_400px]">
          <Panel>
            <PanelHead title="Recent builds" sub={runs ? `${runs.length} total` : ""} actions={<Button size="sm" variant="ghost" asChild><Link to="/history">All builds →</Link></Button>} />
            {!runs ? <Loading label="Loading builds" /> : !runs.length ? (
              <Empty title="No builds yet" action={<Button size="sm" variant="primary" asChild><Link to="/new">Start the first build</Link></Button>}>Upload a brief and documents to run the factory.</Empty>
            ) : (
              <Table>
                <THead><tr><TH>Build ID</TH><TH>Agent</TH><TH>Created</TH><TH className="text-right">Documents</TH><TH className="text-right">Eval score</TH><TH className="text-right">Iterations</TH><TH>Status</TH></tr></THead>
                <TBody>
                  {runs.slice(0, 8).map((r) => (
                    <TR key={r.name} onClick={() => nav(`/history/${r.name}`)}>
                      <TD className="whitespace-nowrap font-mono text-xs text-muted">{r.build_id}</TD>
                      <TD><div className="flex items-center gap-2"><span className="font-medium">{pretty(r.name)}</span>{r.demo && <Badge tone="data">demo</Badge>}</div>
                        <div className="mt-0.5 max-w-[420px] truncate text-xs text-faint">{r.brief}</div></TD>
                      <TD className="whitespace-nowrap text-xs text-muted" title={when(r.created_at)}>{when(r.created_at)}</TD>
                      <TD className="text-right font-mono text-xs">{r.documents ?? "—"}</TD>
                      <TD className="text-right font-mono">{r.score != null ? pct(r.score) : "—"}{r.holdout != null && <div className="text-2xs text-faint">held-out {pct(r.holdout)}</div>}</TD>
                      <TD className="text-right font-mono text-xs">{r.complete ? r.iterations : "—"}</TD>
                      <TD><StatusBadge status={r.status} title={r.status_reasons?.join("; ")} /></TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            )}
          </Panel>

          <Panel>
            <PanelHead title="Factory activity" sub="from pipeline stage records" actions={<Activity className="size-4 text-faint" />} />
            {loading && !data ? <Loading /> : !data?.activity?.length ? <Empty title="No activity recorded yet" /> : (
              <ol className="max-h-[520px] divide-y divide-border/70 overflow-y-auto">
                {data.activity.map((e, i) => {
                  const I = e.status === "failed" ? XCircle : e.status === "skipped" ? MinusCircle : CheckCircle2;
                  return (
                    <li key={i} className="flex gap-2.5 px-4 py-2">
                      <I className={`mt-0.5 size-3.5 shrink-0 ${e.status === "failed" ? "text-bad" : e.status === "skipped" ? "text-faint" : "text-ok"}`} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline gap-2"><span className="text-sm">{e.event}</span>
                          <span className="ml-auto shrink-0 text-2xs text-faint" title={when(e.at)}>{ago(e.at)}{e.approximate && " *"}</span></div>
                        <div className="truncate text-xs text-muted"><Link to={`/history/${e.build}`} className="font-mono text-2xs text-faint hover:text-data">{e.build_id}</Link>{e.detail && ` · ${e.detail}`}</div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
            {data?.activity?.some((e) => e.approximate) && <p className="border-t px-4 py-2 text-2xs text-faint">* Built before stage tracking existed — time taken from when the artifact was written.</p>}
          </Panel>
        </div>
      </div>
    </>
  );
}
