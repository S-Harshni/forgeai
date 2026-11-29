import { Link } from "react-router-dom";
import { ExternalLink } from "lucide-react";
import { PageHeader } from "@/components/app/Layout";
import { Panel, PanelHead, Note, Mono } from "@/components/ui/misc";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { useRuns, completeRuns } from "@/lib/runs";
import { REPO } from "@/lib/api";
import { pct } from "@/lib/utils";

const GH = `${REPO}/blob/main/`, GHT = `${REPO}/tree/main/`;
const L = ({ to, children }) => to.startsWith("http")
  ? <a href={to} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-xs text-data hover:underline">{children}<ExternalLink className="size-3" /></a>
  : <Link to={to} className="text-xs text-data hover:underline">{children}</Link>;

export default function Guide() {
  const { runs } = useRuns();
  const done = completeRuns(runs);
  const r = (n) => done.find((x) => x.name === n);
  const hr = r("hr_policy"), sp = r("ship_spares");
  const CORE = [
    ["Intake interviewer", "≤ 5 clarifying questions; requirements doc with scope, audience, tone, must-answer, must-refuse. In the web build the requester answers them; unanswered questions stay open.", [["/new", "New Agent Build"], ["/history/hr_policy/requirements", "HR requirements"], [GH + "forgeai/intake.py", "intake.py"]]],
    ["Groundability guard", "Each requested topic checked against the documents (relevance, a verified quote, corpus vocabulary). Unsupported topics are flagged and refused.", [["/history/hr_policy/requirements", `HR: ${hr?.gaps?.join(", ") || "—"}`], ["/history/ship_spares/requirements", `Ship: ${sp?.gaps?.join(", ") || "—"}`]]],
    ["Agent generator", "Declarative definition: sectioned prompt, chunking + retrieval parameters, evidence-gated tools, output contract.", [["/config/ship_spares", "Ship spares definition"], ["/tools", "Tool Registry"]]],
    ["Eval generator", "≥ 20 cases from the documents (answerable with source + facts, out-of-scope, ambiguous, multi-document), each verified by a second model. Prompts committed.", [["/history/hr_policy/evalset", `HR: ${hr?.cases ?? "—"} cases`], [GHT + "prompts", "prompts/"]]],
    ["Judge", "Deterministic checks first; different-family LLM judge on single facts; calibrated on known verdicts.", [["/eval/ship_spares", "Evaluation Lab"], ["/config/ship_spares/evaluation", "Judge defences"]]],
    ["Critic–optimizer loop", "Classify failures → one targeted patch → re-run, ≤ 3 iterations, every change logged with before/after; patches that don’t help are reverted.", [["/trace/ship_spares", "Optimization Trace"]]],
    ["Honest reporting", "Definition, per-iteration scorecard, and a report of what still fails and why.", [["/history/hr_policy/report", "HR report"], [GH + "runs/ship_spares/report.md", "report.md"]]],
    ["Runnable product", "Generic runner loads any definition: CLI (chat.py) and the Playground.", [["/playground/ship_spares", "Agent Playground"], [GH + "chat.py", "chat.py"]]],
    ["Two full demonstrations", "HR policy assistant and ship-spares procurement assistant, all artifacts committed, plus an unseen-brief self-test.", [["/history", "Build History"], [GHT + "runs", "runs/"]]],
  ];
  const STRETCH = [
    ["UI and hosting", "done", "This workbench on Render (Groq-served open models) + a static copy on GitHub Pages."],
    ["Human checkpoint", "done", "Requester answers questions and edits/approves requirements before the build (web), or approves requirements.json (CLI)."],
    ["Budget enforcement", "done", "Token and time budgets; early stop after two patches that don’t pay for themselves."],
    ["Regression mode", "partial", "Re-run the exam against an edited agent from the Evaluation Lab; --reuse-evals for regenerated agents. No committed regression run."],
    ["Prompt tournament", "none", "Not attempted."],
    ["Factory vs human baseline", "none", "Not attempted."],
  ];
  return (
    <>
      <PageHeader title="Reviewer guide" sub="OceanAI Jr. GenAI Engineer assignment — each requirement and where to verify it in this workbench." />
      <div className="space-y-4 p-5 lg:p-6">
        <Note tone="info">Review day: open <Link className="text-data underline" to="/new">New Agent Build</Link>, upload the unseen brief and folder, answer (or leave open) the clarifying questions, and build. Or from a terminal: <Mono>python forge.py --brief brief.txt --docs ./folder --out runs/review --auto</Mono></Note>
        <Panel>
          <PanelHead title="Core requirements" sub="9 / 9" />
          <Table>
            <THead><tr><TH>#</TH><TH>Requirement</TH><TH>How ForgeAI meets it</TH><TH>Evidence</TH><TH>Status</TH></tr></THead>
            <TBody>{CORE.map(([t, how, ev], i) => (
              <TR key={t}><TD className="font-mono text-xs text-faint">{i + 1}</TD><TD className="font-medium whitespace-nowrap">{t}</TD><TD className="max-w-[460px] text-xs text-muted">{how}</TD>
                <TD><div className="flex flex-col gap-1">{ev.map(([to, l]) => <L key={to} to={to}>{l}</L>)}</div></TD><TD><Badge tone="ok">met</Badge></TD></TR>
            ))}</TBody>
          </Table>
        </Panel>
        <Panel>
          <PanelHead title="Stretch goals" sub={`${STRETCH.filter((s) => s[1] === "done").length} / ${STRETCH.length} done`} />
          <Table><TBody>{STRETCH.map(([t, st, how]) => (
            <TR key={t}><TD className="font-medium whitespace-nowrap">{t}</TD><TD className="text-xs text-muted">{how}</TD>
              <TD><Badge tone={st === "done" ? "ok" : st === "partial" ? "warn" : "muted"}>{st === "done" ? "done" : st === "partial" ? "built, not demonstrated" : "not attempted"}</Badge></TD></TR>
          ))}</TBody></Table>
        </Panel>
        {hr && sp && <p className="text-xs text-faint">Current demo results: HR {pct(hr.score)} (held-out {pct(hr.holdout)}), ship spares {pct(sp.score)} (held-out {pct(sp.holdout)}).</p>}
      </div>
    </>
  );
}
