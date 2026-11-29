import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export const cn = (...a) => twMerge(clsx(a));
export const pct = (x, d = 0) => (x == null ? "—" : `${(x * 100).toFixed(d)}%`);
export const TYPE_LABEL = { answerable: "Answerable", multi_doc: "Multi-document", ambiguous: "Ambiguous", out_of_scope: "Out of scope" };
export const CAT_LABEL = { retrieval_miss: "Retrieval miss", prompt_defect: "Prompt defect", hallucination: "Hallucination", wrong_refusal: "Wrong refusal" };
export const TOOL_LABEL = { csv_lookup: "CSV lookup", calculator: "Calculator", current_date: "Current date", weather: "Public HTTP API (weather)" };
export const STATUS = {
  ready: { label: "Ready", tone: "ok" }, needs_review: { label: "Needs review", tone: "warn" },
  failed: { label: "Failed", tone: "bad" }, running: { label: "Running", tone: "info" }, incomplete: { label: "Incomplete", tone: "muted" },
};
const ACR = new Set(["hr", "it", "ai", "csv", "faq"]);
export const pretty = (n = "") => n.replace(/^selftest_/, "").split(/[_\s]+/).filter(Boolean)
  .map((w, i) => (ACR.has(w.toLowerCase()) ? w.toUpperCase() : i === 0 ? w[0].toUpperCase() + w.slice(1) : w)).join(" ");
export const when = (t) => {
  if (!t) return "—";
  const d = new Date(t * 1000);
  return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
};
export const ago = (t) => {
  if (!t) return "";
  const s = Math.max(0, Date.now() / 1000 - t);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
};
export const dur = (a, b) => {
  if (!a || !b) return "";
  const s = Math.round(b - a);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;
};
export const bytes = (n) => (n == null ? "—" : n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`);
export const finalOf = (run) => {
  const its = run?.iterations || [];
  const kept = its.filter((i) => i.kept !== false);
  return (kept[kept.length - 1] || its[0] || {}).summary;
};
