import { Link } from "react-router-dom";
import { Globe, Calculator, Calendar, Table2 } from "lucide-react";
import { PageHeader } from "@/components/app/Layout";
import { Panel, PanelHead, Loading, ErrorNote, Mono } from "@/components/ui/misc";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { useApi } from "@/lib/hooks";
import { TOOL_LABEL } from "@/lib/utils";

const ICON = { csv_lookup: Table2, calculator: Calculator, current_date: Calendar, weather: Globe };
const RULE = {
  csv_lookup: "Attached when a CSV is in the documents and the brief refers to catalogue/stock/price/part lookups.",
  calculator: "Attached when the model requests it and the brief asks for totals, costs or other arithmetic (two or more distinct cues attach it even if the model forgets).",
  current_date: "Attached when the brief needs date awareness — today, deadlines, dispatch or delivery dates, lead times.",
  weather: "Attached only when the brief needs live external information (weather, forecast, sea state). An HR agent with this tool would be a factory defect.",
};

export default function Tools() {
  const { data, error, loading } = useApi("/api/tools");
  return (
    <>
      <PageHeader title="Tool Registry" sub="The tools the factory can attach. Selection = the generator model's request ∩ evidence in the brief; every decision, including rejections, is recorded in the agent definition." />
      <div className="space-y-4 p-5 lg:p-6">
        {error && <ErrorNote>{error}</ErrorNote>}
        {loading && <Loading />}
        {data && (
          <>
            <Panel>
              <PanelHead title="Registry" sub={`${data.length} tools`} />
              <Table>
                <THead><tr><TH>Tool</TH><TH>Category</TH><TH>Description</TH><TH>Arguments</TH><TH>Status</TH><TH>Usage</TH></tr></THead>
                <TBody>{data.map((t) => {
                  const I = ICON[t.name] || Table2;
                  return (
                    <TR key={t.name}>
                      <TD><div className="flex items-center gap-2 font-medium"><I className="size-4 text-muted" />{TOOL_LABEL[t.name] || t.name}</div><Mono className="text-faint">{t.name}</Mono></TD>
                      <TD className="text-xs text-muted">{t.category}</TD>
                      <TD className="max-w-[320px] text-xs text-muted">{t.description}</TD>
                      <TD><Mono className="text-muted">{Object.keys(t.args).length ? JSON.stringify(t.args) : "—"}</Mono></TD>
                      <TD><Badge tone="ok" dot>available</Badge>{t.network && <div className="mt-1 text-2xs text-faint">needs network (open-meteo)</div>}</TD>
                      <TD className="text-xs">{t.attached_to.length ? <><span className="font-mono">{t.attached_to.length}/{t.considered}</span> builds<div className="mt-1 flex flex-wrap gap-1">{t.attached_to.map((b) => <Link key={b.name} to={`/config/${b.name}/tools`} className="font-mono text-2xs text-data hover:underline">{b.build_id}</Link>)}</div></>
                        : <span className="text-faint">0/{t.considered} builds — never needed so far</span>}</TD>
                    </TR>
                  );
                })}</TBody>
              </Table>
            </Panel>
            <Panel>
              <PanelHead title="Selection rules" sub="evidence the brief must contain before a tool can be attached" />
              <div className="divide-y divide-border/70">{data.map((t) => (
                <div key={t.name} className="grid gap-2 px-4 py-3 md:grid-cols-[180px_1fr]">
                  <div className="text-sm font-medium">{TOOL_LABEL[t.name] || t.name}</div>
                  <div><p className="text-sm text-muted">{RULE[t.name]}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1">{t.triggers.map((w) => <span key={w} className="rounded border border-strong px-1.5 font-mono text-2xs text-faint">{w}</span>)}</div></div>
                </div>
              ))}</div>
            </Panel>
          </>
        )}
      </div>
    </>
  );
}
