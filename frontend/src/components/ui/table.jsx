import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { cn } from "@/lib/utils";

export const Table = ({ className, ...p }) => (
  <div className="w-full overflow-x-auto"><table className={cn("w-full text-sm border-collapse", className)} {...p} /></div>
);
export const THead = (p) => <thead {...p} />;
export const TBody = (p) => <tbody {...p} />;
export const TR = ({ className, onClick, ...p }) => (
  <tr onClick={onClick} tabIndex={onClick ? 0 : undefined}
    onKeyDown={onClick ? (e) => { if (e.key === "Enter") onClick(e); } : undefined}
    className={cn("border-b border-border/70", onClick && "cursor-pointer hover:bg-hover/60 focus-visible:bg-hover/60 focus:outline-none", className)} {...p} />
);
export const TH = ({ className, ...p }) => <th className={cn("h-8 px-3 text-left text-2xs font-medium uppercase tracking-[0.05em] text-faint whitespace-nowrap border-b border-strong", className)} {...p} />;
export const TD = ({ className, ...p }) => <td className={cn("px-3 py-2 align-top", className)} {...p} />;

/** Sortable header. sort = {key, dir} */
export function SortTH({ k, sort, setSort, children, className }) {
  const on = sort.key === k;
  const I = on ? (sort.dir === "asc" ? ArrowUp : ArrowDown) : ArrowUpDown;
  return (
    <TH className={className} aria-sort={on ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
      <button className={cn("inline-flex items-center gap-1 uppercase hover:text-fg", on && "text-fg")}
        onClick={() => setSort({ key: k, dir: on && sort.dir === "desc" ? "asc" : "desc" })}>
        {children}<I className="size-3" />
      </button>
    </TH>
  );
}
export function sortBy(rows, sort, get) {
  if (!sort?.key) return rows;
  const g = get[sort.key];
  return [...rows].sort((a, b) => {
    const x = g(a), y = g(b);
    const c = typeof x === "number" && typeof y === "number" ? x - y : String(x ?? "").localeCompare(String(y ?? ""));
    return sort.dir === "asc" ? c : -c;
  });
}
