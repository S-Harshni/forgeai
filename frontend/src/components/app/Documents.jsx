import { useEffect, useState } from "react";
import { FileSpreadsheet, FileText, Eye } from "lucide-react";
import { useApi } from "@/lib/hooks";
import { api } from "@/lib/api";
import { bytes, cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Sheet } from "@/components/ui/sheet";
import { Loading, ErrorNote, Empty } from "@/components/ui/misc";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";

export function DocumentPreview({ build, file, onClose }) {
  const [state, setState] = useState({ loading: true });
  useEffect(() => {
    if (!file) return;
    let live = true;
    setState({ loading: true });
    api(`/api/runs/${build}/documents/preview?file=${encodeURIComponent(file)}`)
      .then((d) => live && setState({ data: d })).catch((e) => live && setState({ error: e.message }));
    return () => { live = false; };
  }, [build, file]);
  const d = state.data;
  return (
    <Sheet open={!!file} onOpenChange={(o) => !o && onClose()} title={file} width="max-w-3xl"
      description={d ? (d.kind === "table" ? `${d.total_rows} rows · ${d.columns.length} columns${d.total_rows > d.rows.length ? ` · first ${d.rows.length} shown` : ""}` : `${d.words} words extracted${d.truncated ? " · first 8,000 characters shown" : ""}`) : "Extracted content, exactly as the factory indexed it"}>
      {state.loading ? <Loading label="Extracting" /> : state.error ? <ErrorNote>{state.error}</ErrorNote> : d.kind === "table" ? (
        <Table className="text-xs">
          <THead><tr>{d.columns.map((c) => <TH key={c}>{c}</TH>)}</tr></THead>
          <TBody>{d.rows.map((r, i) => <TR key={i}>{d.columns.map((c) => <TD key={c} className="font-mono text-2xs whitespace-nowrap">{r[c]}</TD>)}</TR>)}</TBody>
        </Table>
      ) : <pre className="whitespace-pre-wrap font-mono text-xs leading-relaxed text-muted">{d.text}</pre>}
    </Sheet>
  );
}

export function DocumentInventory({ build, compact }) {
  const { data, error, loading } = useApi(`/api/runs/${build}/documents`);
  const [open, setOpen] = useState(null);
  if (loading) return <Loading label="Inspecting documents" />;
  if (error) return <div className="p-4"><ErrorNote>{error}</ErrorNote></div>;
  if (!data.files.length) return <Empty title="No documents" />;
  return (
    <>
      {compact ? (
        <ul className="divide-y divide-border/70">
          {data.files.map((f) => (
            <li key={f.name}>
              <button onClick={() => setOpen(f.name)} className="flex w-full items-center gap-2 px-4 py-2 text-left hover:bg-hover/60">
                {f.kind === "table" ? <FileSpreadsheet className="size-3.5 shrink-0 text-data" /> : <FileText className="size-3.5 shrink-0 text-muted" />}
                <span className="min-w-0 flex-1 truncate font-mono text-xs">{f.name}</span>
                <span className="shrink-0 font-mono text-2xs text-faint">{f.kind === "table" ? `${f.rows} rows` : f.words ? `${f.words} w` : ""}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <Table>
          <THead><tr><TH>File</TH><TH>Type</TH><TH className="text-right">Size</TH><TH className="text-right">Content</TH><TH>Processing</TH><TH /></tr></THead>
          <TBody>
            {data.files.map((f) => (
              <TR key={f.name} onClick={() => setOpen(f.name)}>
                <TD className="font-mono text-xs"><span className="inline-flex items-center gap-2">{f.kind === "table" ? <FileSpreadsheet className="size-3.5 text-data" /> : <FileText className="size-3.5 text-muted" />}{f.name}</span></TD>
                <TD className="text-xs uppercase text-muted">{f.type}</TD>
                <TD className="text-right font-mono text-xs">{bytes(f.size)}</TD>
                <TD className="text-right font-mono text-xs text-muted">{f.kind === "table" ? `${f.rows} rows × ${f.columns?.length} cols` : f.words != null ? `${f.words} words` : "—"}</TD>
                <TD>{f.status === "parsed" ? <Badge tone="ok">parsed</Badge> : <Badge tone="bad" title={f.error}>skipped: {f.error}</Badge>}</TD>
                <TD className="text-right"><span className={cn("inline-flex items-center gap-1 text-xs text-data")}><Eye className="size-3.5" />Preview</span></TD>
              </TR>
            ))}
          </TBody>
        </Table>
      )}
      <DocumentPreview build={build} file={open} onClose={() => setOpen(null)} />
    </>
  );
}
