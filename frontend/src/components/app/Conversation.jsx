import { useEffect, useRef, useState } from "react";
import { ArrowUp, FileText, Trash2, Wrench, Loader2, Ban } from "lucide-react";
import { toast } from "sonner";
import { postJSON, STATIC, LIVE_URL } from "@/lib/api";
import { cn, TOOL_LABEL } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

const store = {}; // conversation per build, kept while the app is open

/** Picks suggestions that show range: a tool-backed answer, a plain grounded one, and a refusal. */
function suggestions(run) {
  const ok = (run.transcripts || []).filter((t) => t.verdict?.passed);
  const tool = ok.filter((t) => !t.refused && (t.tool_calls || []).some((c) => !String(c.result).startsWith("REJECTED")));
  const plain = ok.filter((t) => !t.refused && !tool.includes(t));
  const refuse = ok.filter((t) => t.refused && !/cake|recipe/i.test(t.question));
  return [...tool.slice(0, 1), ...plain.slice(0, 2), ...refuse.slice(0, 1)].slice(0, 4).map((t) => t.question);
}

export default function Conversation({ run }) {
  const [msgs, setMsgs] = useState(() => store[run.name] || []);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState({});
  const log = useRef(null);
  useEffect(() => { setMsgs(store[run.name] || []); }, [run.name]);
  useEffect(() => { store[run.name] = msgs; log.current?.scrollTo({ top: log.current.scrollHeight }); }, [msgs, run.name]);

  const send = async (q) => {
    q = (q ?? text).trim();
    if (!q || busy) return;
    setText(""); setBusy(true);
    setMsgs((m) => [...m, { role: "user", text: q }]);
    try {
      const r = await postJSON(`/api/runs/${run.name}/chat`, { question: q });
      setMsgs((m) => [...m, { role: "agent", r }]);
    } catch (e) {
      setMsgs((m) => [...m, { role: "agent", error: e.message }]);
      toast.error("The agent call failed", { description: e.message });
    } finally { setBusy(false); }
  };

  return (
    <div className="flex h-full min-h-[460px] flex-col">
      <div className="flex items-center justify-between border-b px-4 h-10">
        <div className="text-sm font-semibold">Conversation</div>
        <Button size="sm" variant="ghost" disabled={!msgs.length || busy} onClick={() => { setMsgs([]); setOpen({}); }}><Trash2 />Clear</Button>
      </div>
      <div ref={log} className="flex-1 space-y-4 overflow-y-auto px-4 py-4" aria-live="polite">
        {!msgs.length && (
          <div className="mx-auto max-w-lg pt-6 text-center">
            <p className="text-sm text-muted">The agent answers only from this build’s documents and cites the passage it used. Questions the documents can’t answer are declined.</p>
            {STATIC && <p className="mt-2 text-xs text-warn">Static copy: only recorded answers to exam questions are available. <a className="underline" href={LIVE_URL}>Ask anything on the live app.</a></p>}
          </div>
        )}
        {msgs.map((m, i) => m.role === "user" ? (
          <div key={i} className="flex justify-end"><div className="max-w-[80%] rounded border border-strong bg-raised px-3 py-2 text-sm">{m.text}</div></div>
        ) : m.error ? (
          <div key={i} className="max-w-[90%] rounded border border-bad/30 bg-bad/10 px-3 py-2 text-sm text-bad">{m.error}</div>
        ) : (
          <div key={i} className="max-w-[92%]">
            <div className={cn("text-sm leading-relaxed", m.r.refused && !m.r.sources?.length && "text-muted")}>
              {m.r.refused && !m.r.sources?.length && <Ban className="mr-1.5 inline size-3.5 -translate-y-px text-warn" />}{m.r.answer}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {m.r.refused && (m.r.sources?.length
                ? <Badge tone="warn" title="Part of the question was answered from the cited passages; the rest isn’t in the documents.">Partially answered — rest not in documents</Badge>
                : <Badge tone="warn">Declined — insufficient information in documents</Badge>)}
              {(m.r.sources || []).map((s) => (
                <button key={s.id} onClick={() => setOpen((o) => ({ ...o, [i]: o[i] === s.id ? null : s.id }))} aria-expanded={open[i] === s.id}
                  className={cn("inline-flex items-center gap-1 rounded border px-1.5 h-5 font-mono text-2xs text-data hover:bg-data/10", open[i] === s.id ? "border-data/60 bg-data/10" : "border-data/30")}>
                  <FileText className="size-3" />{s.id}
                </button>
              ))}
              {m.r.auto_cited && <span className="text-2xs text-faint" title="The model returned no source ids; the runtime matched the answer to these passages.">attributed by runtime</span>}
              <span className="ml-auto font-mono text-2xs text-faint">{m.r.replay ? "recorded" : `${(m.r.latency_ms / 1000).toFixed(1)}s`}</span>
            </div>
            {open[i] && (
              <blockquote className="mt-2 border-l-2 border-data bg-data/5 px-3 py-2 text-xs leading-relaxed text-muted">
                <div className="mb-1 font-mono text-2xs text-data">{open[i]}</div>
                {(m.r.sources || []).find((s) => s.id === open[i])?.text || "No passage text recorded."}
              </blockquote>
            )}
            {(m.r.tool_calls || []).filter((t) => !String(t.result).startsWith("REJECTED")).map((t, k) => (
              <div key={k} className="mt-1.5 flex items-start gap-1.5 text-xs text-muted">
                <Wrench className="mt-0.5 size-3 shrink-0 text-faint" /><span><span className="text-fg">{TOOL_LABEL[t.tool] || t.tool}</span> <code className="font-mono text-2xs text-faint">{JSON.stringify(t.args)}</code> → {String(t.result).slice(0, 160)}</span>
              </div>
            ))}
            {m.r.gate && <div className="mt-1 text-2xs text-faint">Abstained before generation: {m.r.gate}</div>}
          </div>
        ))}
        {busy && <div className="flex items-center gap-2 text-xs text-muted"><Loader2 className="size-3.5 animate-spin text-accent" />Retrieving passages and generating…</div>}
      </div>
      {!msgs.length && (
        <div className="border-t px-4 py-2.5">
          <div className="label-xs mb-1.5">Suggested — taken from this agent’s passing exam cases</div>
          <div className="flex flex-col gap-1">{suggestions(run).map((q) => (
            <button key={q} onClick={() => send(q)} className="truncate rounded px-2 py-1 text-left text-sm text-muted hover:bg-hover hover:text-fg">→ {q}</button>
          ))}</div>
        </div>
      )}
      <form className="flex items-end gap-2 border-t bg-bg/40 p-3" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <label htmlFor="pg-q" className="sr-only">Message</label>
        <textarea id="pg-q" rows={1} value={text} maxLength={1000} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
          placeholder="Ask about anything in this agent's documents…"
          className="max-h-32 min-h-[34px] flex-1 resize-none rounded border border-strong bg-panel px-3 py-1.5 text-sm placeholder:text-faint focus:border-accent/60 focus:outline-none focus:ring-2 focus:ring-accent/20" />
        <Button type="submit" variant="primary" disabled={!text.trim() || busy} aria-label="Send"><ArrowUp />Send</Button>
      </form>
    </div>
  );
}
