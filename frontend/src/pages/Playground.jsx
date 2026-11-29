import { Link, useParams } from "react-router-dom";
import { SlidersHorizontal } from "lucide-react";
import { PageHeader } from "@/components/app/Layout";
import { BuildPicker, useBuildParam } from "@/components/app/BuildPicker";
import Conversation from "@/components/app/Conversation";
import { DocumentInventory } from "@/components/app/Documents";
import { Panel, PanelHead, Loading, ErrorNote, Note, KV } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useRun } from "@/lib/hooks";
import { pct, TOOL_LABEL } from "@/lib/utils";

export default function Playground() {
  const { name } = useParams();
  const { current } = useBuildParam(name, "/playground");
  const { run, error, loading } = useRun(current);
  const a = run?.agent;
  return (
    <>
      <PageHeader title="Agent Playground" sub="Talk to the generated agent. It runs the same definition, retrieval and tools the exam used — not a separate chatbot."
        actions={<BuildPicker value={current} base="/playground" />} />
      {error && <div className="p-6"><ErrorNote>{error}</ErrorNote></div>}
      {loading && !run && <Loading />}
      {run && a && (
        <div className="grid gap-4 p-5 lg:p-6 xl:grid-cols-[340px_minmax(0,1fr)]">
          <div className="space-y-4">
            <Panel>
              <PanelHead title={a.name} sub={`v${a.version}`} actions={<Button size="icon" variant="ghost" asChild aria-label="Open configuration"><Link to={`/config/${run.name}`}><SlidersHorizontal /></Link></Button>} />
              <div className="space-y-3 p-4 text-sm">
                <p className="text-muted">{a.description}</p>
                <div className="flex flex-wrap gap-1.5"><Badge tone="ok">final {pct(run.score)}</Badge><Badge tone="data">held-out {pct(run.holdout)}</Badge>{run.demo && <Badge>demo build</Badge>}</div>
              </div>
            </Panel>
            <Panel>
              <PanelHead title="Attached tools" />
              <div className="p-4">{a.tools.length ? <ul className="space-y-2">{a.tools.map((t) => (
                <li key={t}><div className="text-sm">{TOOL_LABEL[t] || t}</div><div className="text-xs text-faint">{(a.tool_rationale?.[t] || "").replace(/^ATTACHED( by rule)? - /, "").slice(0, 140)}</div></li>
              ))}</ul> : <p className="text-sm text-muted">None — this agent answers from documents only.</p>}</div>
            </Panel>
            <Panel><PanelHead title="Document sources" sub="click to preview" /><DocumentInventory build={run.name} compact /></Panel>
            <Panel><PanelHead title="Configuration" />
              <div className="px-4 py-1"><KV rows={[["Model", run.meta?.provider === "openai" ? "provider default (hosted)" : (a.model || "default")], ["Chunks", `${a.retrieval.chunk_size} w / ${a.retrieval.overlap} overlap`], ["Top-k", a.retrieval.top_k],
                ["Abstain below", a.retrieval.min_relevance], ["Max answer words", a.output_contract.max_words], ["Citations", a.output_contract.citations_required ? "required" : "optional"]]} /></div>
            </Panel>
          </div>
          <Panel className="min-h-[620px] xl:h-[calc(100vh-150px)] xl:sticky xl:top-4"><Conversation run={run} /></Panel>
        </div>
      )}
      {!current && !loading && <div className="p-6"><Note tone="muted">No completed builds yet. <Link className="text-data underline" to="/new">Build an agent</Link> first.</Note></div>}
    </>
  );
}
