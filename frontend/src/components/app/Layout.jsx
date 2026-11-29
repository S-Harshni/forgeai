import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Drawer } from "vaul";
import { ClipboardCheck, FlaskConical, GitCompareArrows, Github, History, LayoutDashboard, Menu, MessagesSquare, Plus, Search, SlidersHorizontal, Wrench } from "lucide-react";
import { cn } from "@/lib/utils";
import { useRuns } from "@/lib/runs";
import { REPO, STATIC, LIVE_URL } from "@/lib/api";
import { Kbd } from "@/components/ui/misc";
import CommandMenu from "./CommandMenu";

export const NAV = [
  { group: "Factory", items: [
    { to: "/", label: "Factory Overview", icon: LayoutDashboard, end: true },
    { to: "/new", label: "New Agent Build", icon: Plus },
    { to: "/history", label: "Build History", icon: History },
  ] },
  { group: "Inspect", items: [
    { to: "/eval", label: "Evaluation Lab", icon: FlaskConical },
    { to: "/config", label: "Agent Configurations", icon: SlidersHorizontal },
    { to: "/trace", label: "Optimization Trace", icon: GitCompareArrows },
    { to: "/playground", label: "Agent Playground", icon: MessagesSquare },
  ] },
  { group: "Registry", items: [{ to: "/tools", label: "Tool Registry", icon: Wrench }] },
];

function Wordmark() {
  return (
    <div className="flex items-center gap-2.5 px-3 h-12 border-b">
      <svg viewBox="0 0 24 24" className="size-5" aria-hidden="true"><rect x="1" y="1" width="22" height="22" rx="4" className="fill-raised stroke-strong" /><rect x="7" y="7" width="10" height="10" rx="1" fill="none" className="stroke-accent" strokeWidth="2.4" /></svg>
      <div className="leading-tight"><div className="text-sm font-semibold">ForgeAI</div><div className="text-2xs text-faint">Agent engineering workbench</div></div>
    </div>
  );
}

function ModelStatus() {
  const { health, runs } = useRuns();
  const running = runs?.filter((r) => r.status === "running") || [];
  let dot = "bg-faint", text = "Checking models…", sub = "";
  if (STATIC) { dot = "bg-faint"; text = "Static copy"; sub = "recorded builds only"; }
  else if (health?.error) { dot = "bg-bad"; text = "Server unreachable"; }
  else if (health) { dot = health.models_ready ? "bg-ok" : "bg-bad"; text = health.models_ready ? "Models online" : "Models unavailable"; sub = `${health.gen_model} · judge ${health.judge_model}`; }
  return (
    <div className="px-3 py-2.5 border-t space-y-1.5">
      {running.map((r) => (
        <NavLink key={r.name} to={`/history/${r.name}`} className="flex items-center gap-2 text-xs text-info hover:underline">
          <span className="size-1.5 rounded-full bg-info animate-pulse2" />Building {r.name}
        </NavLink>
      ))}
      <div className="flex items-center gap-2 text-xs"><span className={cn("size-1.5 rounded-full", dot)} /><span className="text-muted">{text}</span></div>
      {sub && <div className="font-mono text-2xs text-faint truncate" title={sub}>{sub}</div>}
      {STATIC && <a href={LIVE_URL} className="block text-2xs text-data hover:underline">Open the live app →</a>}
    </div>
  );
}

function Nav({ onNavigate }) {
  return (
    <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-4" aria-label="Main">
      {NAV.map((g) => (
        <div key={g.group}>
          <div className="label-xs px-2 mb-1">{g.group}</div>
          {g.items.map(({ to, label, icon: I, end }) => (
            <NavLink key={to} to={to} end={end} onClick={onNavigate}
              className={({ isActive }) => cn("flex items-center gap-2.5 rounded px-2 h-8 text-sm text-muted hover:bg-hover hover:text-fg",
                isActive && "bg-hover text-fg shadow-[inset_2px_0_0_hsl(var(--accent))]")}>
              <I className="size-4 shrink-0" />{label}
            </NavLink>
          ))}
        </div>
      ))}
      <div>
        <div className="label-xs px-2 mb-1">Assignment</div>
        <NavLink to="/guide" onClick={onNavigate} className={({ isActive }) => cn("flex items-center gap-2.5 rounded px-2 h-8 text-sm text-muted hover:bg-hover hover:text-fg", isActive && "bg-hover text-fg shadow-[inset_2px_0_0_hsl(var(--accent))]")}>
          <ClipboardCheck className="size-4" />Reviewer guide
        </NavLink>
        <a href={REPO} target="_blank" rel="noopener" className="flex items-center gap-2.5 rounded px-2 h-8 text-sm text-muted hover:bg-hover hover:text-fg"><Github className="size-4" />Source code</a>
      </div>
    </nav>
  );
}

export default function Layout() {
  const [cmd, setCmd] = useState(false);
  const [mobile, setMobile] = useState(false);
  const loc = useLocation();
  const nav = useNavigate();
  useEffect(() => {
    const f = (e) => {
      if ((e.key === "k" && (e.metaKey || e.ctrlKey))) { e.preventDefault(); setCmd((o) => !o); }
      if (e.key === "n" && e.altKey) { e.preventDefault(); nav("/new"); }
    };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [nav]);
  useEffect(() => { document.getElementById("main")?.scrollTo?.(0, 0); }, [loc.pathname]);
  const mac = typeof navigator !== "undefined" && /Mac/.test(navigator.platform);
  return (
    <div className="flex h-screen overflow-hidden">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-accent focus:px-3 focus:py-1.5 focus:text-accent-fg">Skip to content</a>
      <aside className="hidden md:flex w-[232px] shrink-0 flex-col border-r bg-panel">
        <Wordmark />
        <button onClick={() => setCmd(true)} className="mx-2 mt-3 flex h-8 items-center gap-2 rounded border border-strong bg-bg px-2.5 text-xs text-faint hover:text-muted">
          <Search className="size-3.5" />Search builds, cases…<span className="ml-auto"><Kbd>{mac ? "⌘K" : "Ctrl K"}</Kbd></span>
        </button>
        <Nav />
        <ModelStatus />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="md:hidden flex h-12 items-center gap-2 border-b bg-panel px-3">
          <Drawer.Root direction="left" open={mobile} onOpenChange={setMobile}>
            <Drawer.Trigger asChild><button className="rounded p-1.5 text-muted hover:bg-hover" aria-label="Open navigation"><Menu className="size-5" /></button></Drawer.Trigger>
            <Drawer.Portal>
              <Drawer.Overlay className="fixed inset-0 z-40 bg-black/60" />
              <Drawer.Content className="fixed inset-y-0 left-0 z-50 flex w-[260px] flex-col border-r bg-panel">
                <Drawer.Title className="sr-only">Navigation</Drawer.Title>
                <Wordmark /><Nav onNavigate={() => setMobile(false)} /><ModelStatus />
              </Drawer.Content>
            </Drawer.Portal>
          </Drawer.Root>
          <span className="text-sm font-semibold">ForgeAI</span>
          <button onClick={() => setCmd(true)} className="ml-auto rounded p-1.5 text-muted hover:bg-hover" aria-label="Search"><Search className="size-4" /></button>
        </header>
        <main id="main" tabIndex={-1} className="flex-1 overflow-y-auto focus:outline-none">
          <Outlet />
        </main>
      </div>
      <CommandMenu open={cmd} onOpenChange={setCmd} />
    </div>
  );
}

/** Standard page header used by every page. */
export function PageHeader({ title, sub, actions, children }) {
  return (
    <div className="border-b bg-panel/40">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 lg:px-6 py-3.5">
        <div className="min-w-0 flex-1"><h1 className="text-base font-semibold">{title}</h1>{sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}</div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  );
}
