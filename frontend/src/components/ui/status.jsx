import { Badge } from "./badge";
import { STATUS } from "@/lib/utils";

export function StatusBadge({ status, title }) {
  const s = STATUS[status] || { label: status, tone: "muted" };
  return <Badge tone={s.tone} dot={status === "running" ? "pulse" : true} title={title}>{s.label}</Badge>;
}
export function PassFail({ passed, label }) {
  return <Badge tone={passed ? "ok" : "bad"}>{label || (passed ? "Pass" : "Fail")}</Badge>;
}
