import { useEffect, useState } from "react";
import { Command } from "cmdk";
import { useNavigate } from "react-router-dom";
import * as D from "@radix-ui/react-dialog";
import { FileQuestion, Box, CornerDownLeft } from "lucide-react";
import { useRuns, completeRuns } from "@/lib/runs";
import { getRun } from "@/lib/api";
import { NAV } from "./Layout";
import { pretty, TYPE_LABEL } from "@/lib/utils";

const item = "flex items-center gap-2.5 rounded px-2.5 h-8 text-sm text-muted cursor-pointer data-[selected=true]:bg-hover data-[selected=true]:text-fg";

export default function CommandMenu({ open, onOpenChange }) {
  const nav = useNavigate();
  const { runs } = useRuns();
  const [cases, setCases] = useState([]);
  useEffect(() => {
    if (!open || cases.length) return;
    Promise.all(completeRuns(runs).map((r) => getRun(r.name).catch(() => null))).then((all) =>
      setCases(all.filter(Boolean).flatMap((run) => run.evals.map((c) => ({ run: run.name, id: c.id, q: c.question, type: c.type })))));
  }, [open, runs, cases.length]);
  const go = (to) => { onOpenChange(false); nav(to); };
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 bg-black/60" />
        <D.Content className="fixed left-1/2 top-[14%] z-50 w-[min(640px,calc(100%-24px))] -translate-x-1/2 overflow-hidden rounded-lg border border-strong bg-panel shadow-2xl shadow-black/60">
          <D.Title className="sr-only">Search</D.Title><D.Description className="sr-only">Search pages, builds and evaluation cases</D.Description>
          <Command loop label="Command menu" className="[&_[cmdk-group-heading]]:label-xs [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:pb-1">
            <Command.Input autoFocus placeholder="Search pages, builds, evaluation questions…" className="h-11 w-full border-b bg-transparent px-4 text-sm outline-none placeholder:text-faint" />
            <Command.List className="max-h-[52vh] overflow-y-auto p-1.5">
              <Command.Empty className="px-3 py-6 text-center text-sm text-muted">No matches.</Command.Empty>
              <Command.Group heading="Pages">
                {NAV.flatMap((g) => g.items).map(({ to, label, icon: I }) => (
                  <Command.Item key={to} value={`page ${label}`} onSelect={() => go(to)} className={item}><I className="size-4" />{label}</Command.Item>
                ))}
                <Command.Item value="page reviewer guide assignment" onSelect={() => go("/guide")} className={item}><Box className="size-4" />Reviewer guide</Command.Item>
              </Command.Group>
              <Command.Group heading="Builds">
                {(runs || []).map((r) => (
                  <Command.Item key={r.name} value={`build ${r.build_id} ${r.name} ${r.agent} ${r.brief}`} onSelect={() => go(`/history/${r.name}`)} className={item}>
                    <Box className="size-4" /><span className="font-mono text-xs text-faint">{r.build_id}</span><span className="truncate">{pretty(r.name)}</span>
                  </Command.Item>
                ))}
              </Command.Group>
              {cases.length > 0 && (
                <Command.Group heading="Evaluation cases">
                  {cases.map((c) => (
                    <Command.Item key={`${c.run}-${c.id}`} value={`case ${c.run} ${c.id} ${c.q}`} onSelect={() => go(`/eval/${c.run}?case=${c.id}`)} className={item}>
                      <FileQuestion className="size-4 shrink-0" /><span className="font-mono text-2xs text-faint shrink-0">{pretty(c.run)} · {c.id}</span><span className="truncate">{c.q}</span>
                      <span className="ml-auto shrink-0 text-2xs text-faint">{TYPE_LABEL[c.type]}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
            </Command.List>
            <div className="flex items-center gap-3 border-t px-3 h-8 text-2xs text-faint"><span className="inline-flex items-center gap-1"><CornerDownLeft className="size-3" />open</span><span>↑↓ move</span><span>esc close</span></div>
          </Command>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
