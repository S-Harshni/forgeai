import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Plus, Search } from "lucide-react";
import { PageHeader } from "@/components/app/Layout";
import { Panel, Loading, Empty, ErrorNote } from "@/components/ui/misc";
import { Table, THead, TBody, TR, TH, TD, SortTH, sortBy } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useRuns } from "@/lib/runs";
import { pct, pretty, when, TOOL_LABEL } from "@/lib/utils";

const GET = { id: (r) => r.build_id, name: (r) => pretty(r.name), created: (r) => r.created_at, docs: (r) => r.documents ?? -1,
  score: (r) => r.score ?? -1, iters: (r) => r.iterations, status: (r) => r.status };

export default function History() {
  const { runs, error } = useRuns();
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [kind, setKind] = useState("all");
  const [sort, setSort] = useState({ key: "created", dir: "desc" });
  const rows = useMemo(() => sortBy((runs || []).filter((r) =>
    (status === "all" || r.status === status) && (kind === "all" || (kind === "demo") === r.demo) &&
    (!q || `${r.build_id} ${r.name} ${r.agent} ${r.brief}`.toLowerCase().includes(q.toLowerCase()))), sort, GET), [runs, q, status, kind, sort]);
  return (
    <>
      <PageHeader title="Build History" sub="Every factory build with its inputs, outcome and artifacts. Open a build to inspect requirements, documents, definition, exam, results, optimization log and report."
        actions={<Button variant="primary" asChild><Link to="/new"><Plus />New build</Link></Button>} />
      <div className="space-y-3 p-5 lg:p-6">
        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full max-w-sm"><Search className="pointer-events-none absolute left-2.5 top-2 size-4 text-faint" />
            <Input aria-label="Search builds" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by ID, name or brief" className="pl-8" /></div>
          <Select label="Status" value={status} onChange={setStatus} options={[{ value: "all", label: "All" }, { value: "ready", label: "Ready" }, { value: "needs_review", label: "Needs review" }, { value: "running", label: "Running" }, { value: "failed", label: "Failed" }]} />
          <Select label="Source" value={kind} onChange={setKind} options={[{ value: "all", label: "All" }, { value: "demo", label: "Demo builds" }, { value: "user", label: "User builds" }]} />
          <span className="ml-auto font-mono text-xs text-faint">{rows.length} of {runs?.length ?? 0}</span>
        </div>
        <Panel>
          {!runs ? <Loading /> : !rows.length ? (
            <Empty title={runs.length ? "No builds match these filters" : "No builds yet"}
              action={runs.length ? <Button size="sm" onClick={() => { setQ(""); setStatus("all"); setKind("all"); }}>Clear filters</Button> : <Button size="sm" variant="primary" asChild><Link to="/new">New build</Link></Button>} />
          ) : (
            <Table>
              <THead><tr>
                <SortTH k="id" sort={sort} setSort={setSort}>Build ID</SortTH><SortTH k="name" sort={sort} setSort={setSort}>Agent / brief</SortTH>
                <SortTH k="created" sort={sort} setSort={setSort}>Created</SortTH><SortTH k="docs" sort={sort} setSort={setSort} className="text-right">Docs</SortTH>
                <TH>Tools</TH><SortTH k="score" sort={sort} setSort={setSort} className="text-right">Eval score</SortTH>
                <SortTH k="iters" sort={sort} setSort={setSort} className="text-right">Iterations</SortTH><SortTH k="status" sort={sort} setSort={setSort}>Status</SortTH>
              </tr></THead>
              <TBody>
                {rows.map((r) => (
                  <TR key={r.name} onClick={() => nav(`/history/${r.name}`)}>
                    <TD className="whitespace-nowrap font-mono text-xs text-muted">{r.build_id}</TD>
                    <TD className="max-w-[460px]"><div className="flex items-center gap-2"><span className="font-medium">{pretty(r.name)}</span>{r.demo && <Badge tone="data">demo</Badge>}</div>
                      <div className="mt-0.5 line-clamp-2 text-xs text-faint">{r.brief}</div></TD>
                    <TD className="whitespace-nowrap text-xs text-muted">{when(r.created_at)}</TD>
                    <TD className="text-right font-mono text-xs">{r.documents ?? "—"}</TD>
                    <TD className="text-xs text-muted">{r.tools.length ? r.tools.map((t) => TOOL_LABEL[t] || t).join(", ") : <span className="text-faint">none</span>}</TD>
                    <TD className="text-right font-mono">{pct(r.score)}<div className="text-2xs text-faint">{r.total ? `${r.passed}/${r.total} cases` : ""}</div></TD>
                    <TD className="text-right font-mono text-xs">{r.complete ? r.iterations : "—"}</TD>
                    <TD><StatusBadge status={r.status} title={r.status_reasons?.join("; ")} />{r.status_reasons?.length > 0 && <div className="mt-1 max-w-[220px] text-2xs text-faint">{r.status_reasons[0]}</div>}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </Panel>
      </div>
    </>
  );
}
