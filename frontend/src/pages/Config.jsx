import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Download, Loader2, RotateCcw, Save, Copy, FlaskConical, Check, X } from "lucide-react";
import { PageHeader } from "@/components/app/Layout";
import { BuildPicker, useBuildParam } from "@/components/app/BuildPicker";
import { Panel, PanelHead, Loading, ErrorNote, Note, KV, Mono } from "@/components/ui/misc";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { forgetRun, STATIC, api } from "@/lib/api";
import { useRun, useApi } from "@/lib/hooks";
import { pct, TOOL_LABEL } from "@/lib/utils";
import { RequirementsTab } from "./BuildDetail";

const TABS = [["prompt", "System Prompt"], ["requirements", "Requirements"], ["retrieval", "Retrieval"], ["tools", "Tools"], ["contract", "Output Contract"], ["evaluation", "Evaluation Settings"]];

function download(name, obj) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click(); URL.revokeObjectURL(url);
}

function PromptEditor({ run, onSaved }) {
  const a = run.agent;
  const [draft, setDraft] = useState(a.prompt_sections);
  const [saving, setSaving] = useState(false);
  useEffect(() => setDraft(a.prompt_sections), [a]);
  const changed = Object.keys(draft).filter((k) => draft[k].trim() !== a.prompt_sections[k].trim());
  const save = async () => {
    setSaving(true);
    try {
      const r = await api(`/api/runs/${run.name}/agent`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt_sections: draft }) });
      toast.success(`Saved as v${r.agent.version}`, { description: "Not yet evaluated — re-run the evaluation in the Evaluation Lab to measure it." });
      onSaved();
    } catch (e) { toast.error("Save failed", { description: e.message }); }
    setSaving(false);
  };
  const full = Object.entries(draft).map(([k, v]) => `## ${k.toUpperCase()}\n${v}`).join("\n\n");
  return (
    <Panel>
      <PanelHead title="System prompt" sub={`version ${a.version} · ${Object.keys(draft).length} sections · as sent to the model`}
        actions={<>
          <Button size="sm" variant="ghost" onClick={() => navigator.clipboard.writeText(full).then(() => toast.success("Prompt copied"), () => toast.error("Clipboard unavailable"))}><Copy />Copy</Button>
          {!STATIC && <><Button size="sm" variant="ghost" disabled={!changed.length || saving} onClick={() => setDraft(a.prompt_sections)}><RotateCcw />Discard</Button>
            <Button size="sm" variant="primary" disabled={!changed.length || saving} onClick={save}>{saving ? <Loader2 className="animate-spin" /> : <Save />}Save as v{a.version + 1}</Button></>}
        </>} />
      {changed.length > 0 && <div className="px-4 pt-3"><Note tone="info">Unsaved changes in: {changed.join(", ")}. Saving creates a new version; the stored evaluation results still describe v{a.version}.</Note></div>}
      <div className="divide-y divide-border/70">
        {Object.keys(draft).map((k) => (
          <div key={k} className="px-4 py-3">
            <label htmlFor={`sec-${k}`} className="mb-1.5 flex items-center gap-2 font-mono text-2xs uppercase tracking-wider text-accent">§ {k}{changed.includes(k) && <Badge tone="warn">edited</Badge>}</label>
            <Textarea id={`sec-${k}`} readOnly={STATIC} value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })}
              rows={Math.min(14, Math.max(3, draft[k].split("\n").length + 1))} className="font-mono text-xs" />
          </div>
        ))}
      </div>
    </Panel>
  );
}

function ToolsTab({ run }) {
  const { data } = useApi("/api/tools");
  const a = run.agent;
  return (
    <Panel>
      <PanelHead title="Tool selection" sub="a tool is attached only when the model requests it and the brief contains evidence it is needed" />
      <Table>
        <THead><tr><TH>Tool</TH><TH>Category</TH><TH>Description</TH><TH>Decision for this agent</TH><TH>Status</TH></tr></THead>
        <TBody>{(data || Object.keys(a.tool_rationale).map((name) => ({ name }))).map((t) => {
          const on = a.tools.includes(t.name), why = a.tool_rationale?.[t.name] || "";
          return (
            <TR key={t.name}>
              <TD className="font-medium whitespace-nowrap">{TOOL_LABEL[t.name] || t.name}<div className="font-mono text-2xs text-faint">{t.name}</div></TD>
              <TD className="text-xs text-muted">{t.category}</TD>
              <TD className="max-w-[300px] text-xs text-muted">{t.description}</TD>
              <TD className="max-w-[380px] text-xs text-muted">{why.replace(/^(ATTACHED|REJECTED|not attached)( by rule)? - /, "")}</TD>
              <TD>{on ? <Badge tone="ok"><Check className="size-3" />Attached</Badge> : why.startsWith("REJECTED") ? <Badge tone="bad"><X className="size-3" />Rejected</Badge> : <Badge>Not needed</Badge>}</TD>
            </TR>
          );
        })}</TBody>
      </Table>
    </Panel>
  );
}

export default function Config() {
  const { name, tab = "prompt" } = useParams();
  const nav = useNavigate();
  const { current } = useBuildParam(name, "/config");
  const { run, error, loading, reload } = useRun(current);
  const a = run?.agent;
  const lastEvaluated = run?.iterations?.filter((i) => i.kept !== false).slice(-1)[0]?.version ?? 0;
  return (
    <>
      <PageHeader title="Agent Configurations" sub="The declarative definition the factory produced. This is exactly what the runtime loads in the Playground and the exam."
        actions={<>
          <BuildPicker value={current} base="/config" suffix={`/${tab}`} />
          {a && <Button size="sm" onClick={() => download(`${run.name}_agent.json`, a)}><Download />Export agent.json</Button>}
        </>} />
      {error && <div className="p-6"><ErrorNote>{error}</ErrorNote></div>}
      {loading && !run && <Loading />}
      {run && a && (
        <Tabs value={tab} onValueChange={(t) => nav(`/config/${current}/${t}`)}>
          <div className="border-b bg-panel/40 px-5 lg:px-6"><TabsList className="border-0">{TABS.map(([k, l]) => <TabsTrigger key={k} value={k}>{l}</TabsTrigger>)}</TabsList></div>
          <div className="space-y-4 p-5 lg:p-6">
            {a.version > lastEvaluated && <Note>Definition v{a.version} has been edited since the factory evaluated v{lastEvaluated}. <Link className="text-data underline" to={`/eval/${run.name}`}>Re-run the evaluation</Link> to measure it.</Note>}
            <TabsContent value="prompt"><PromptEditor run={run} onSaved={() => { forgetRun(run.name); reload(); }} /></TabsContent>
            <TabsContent value="requirements"><RequirementsTab req={run.requirements} /></TabsContent>
            <TabsContent value="retrieval">
              <div className="grid gap-4 xl:grid-cols-2">
                <Panel><PanelHead title="Retrieval configuration" sub="used by this agent at runtime" />
                  <div className="px-4 py-1"><KV rows={[["Chunk size", `${a.retrieval.chunk_size} words`], ["Chunk overlap", `${a.retrieval.overlap} words`], ["Retrieval top-k", a.retrieval.top_k],
                    ["Similarity threshold", `${a.retrieval.min_relevance} (abstain below this)`], ["Query rewrite", a.retrieval.query_rewrite ? "on" : "off (fallback rewrite only before abstaining)"],
                    ["Configured mode", a.retrieval.mode], ["Embedding model", run.retrieval_runtime?.embedding_model || "none installed"], ["Retrieval method", run.retrieval_runtime?.method]]} /></div>
                </Panel>
                <Panel><PanelHead title="How retrieval works" />
                  <div className="space-y-2 p-4 text-sm text-muted">
                    <p>Documents are split into sentence-aware windows of {a.retrieval.chunk_size} words ({a.retrieval.overlap} overlap); each CSV row is its own chunk.</p>
                    <p>Queries are ranked with BM25{run.retrieval_runtime?.embedding_model ? " fused with embedding similarity" : ""}. Relevance is {run.retrieval_runtime?.relevance}; if the best chunk scores below {a.retrieval.min_relevance}, the agent rewrites the query once and otherwise declines without calling the model.</p>
                    <p>Unknown query words are mapped to the nearest corpus word (edit distance ≤ 2), so typos still retrieve.</p>
                  </div>
                </Panel>
              </div>
            </TabsContent>
            <TabsContent value="tools"><ToolsTab run={run} /></TabsContent>
            <TabsContent value="contract">
              <div className="grid gap-4 xl:grid-cols-2">
                <Panel><PanelHead title="Output contract" />
                  <div className="px-4 py-1"><KV rows={[["Format", a.output_contract.format], ["Citations required", String(a.output_contract.citations_required)], ["Max words", a.output_contract.max_words], ["Refusal message", a.output_contract.refusal_message]]} /></div>
                </Panel>
                <Panel><PanelHead title="Schema" sub="what every answer must parse as" />
                  <pre className="overflow-x-auto px-4 py-3 font-mono text-xs leading-relaxed text-muted">{JSON.stringify({ type: "object", required: ["answer", "citations", "refused"], properties: { answer: { type: "string", maxWords: a.output_contract.max_words }, citations: { type: "array", items: { type: "string", description: "chunk id or tool:<name>" } }, refused: { type: "boolean" } } }, null, 2)}</pre>
                </Panel>
              </div>
            </TabsContent>
            <TabsContent value="evaluation">
              <div className="grid gap-4 xl:grid-cols-2">
                <Panel><PanelHead title="Evaluation settings" sub="how this build was tested" />
                  <div className="px-4 py-1"><KV rows={[["Generator model", run.meta?.generator || "—"], ["Judge model", run.meta?.judge || "—"], ["Cases", `${run.evals.length} (target ≥ 20)`],
                    ["Split", "every 3rd case per type held out"], ["Pass rule (answerable)", "≥ 60% of expected facts stated, grounded, cited"], ["Pass rule (out of scope)", "declined"],
                    ["Max optimization iterations", run.meta?.max_iters ?? 3], ["Keep rule", "dev score strictly improves"], ["Judge agreement", `${pct(run.calibration?.agreement)} on ${run.calibration?.n} known-answer checks`]]} /></div>
                </Panel>
                <Panel><PanelHead title="Judge defences" />
                  <ul className="space-y-2 p-4 text-sm text-muted">
                    <li><b className="text-fg">Position bias:</b> the judge never compares two answers — it rules on one fact at a time.</li>
                    <li><b className="text-fg">Self-preference:</b> the judge is a different model family from the generator, and only sees facts code couldn’t match.</li>
                    <li><b className="text-fg">Verbosity:</b> answers are truncated for judging; figures are checked deterministically, so padding can’t talk past a wrong number.</li>
                    <li><b className="text-fg">Calibration:</b> agreement is measured on answers with known verdicts, including padded wrong ones, and reported.</li>
                  </ul>
                  <div className="border-t px-4 py-2.5"><Button size="sm" asChild><Link to={`/eval/${run.name}`}><FlaskConical />Open in Evaluation Lab</Link></Button></div>
                </Panel>
              </div>
            </TabsContent>
          </div>
        </Tabs>
      )}
    </>
  );
}
