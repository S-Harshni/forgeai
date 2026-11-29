import * as T from "@radix-ui/react-tabs";
import { cn } from "@/lib/utils";

export const Tabs = T.Root;
export const TabsContent = ({ className, ...p }) => <T.Content className={cn("focus:outline-none", className)} {...p} />;
export function TabsList({ className, ...p }) {
  return <T.List className={cn("flex items-center gap-0.5 border-b border-border overflow-x-auto", className)} {...p} />;
}
export function TabsTrigger({ className, count, children, ...p }) {
  return (
    <T.Trigger className={cn("relative h-9 px-3 text-sm text-muted hover:text-fg data-[state=active]:text-fg data-[state=active]:after:absolute data-[state=active]:after:inset-x-2 data-[state=active]:after:-bottom-px data-[state=active]:after:h-0.5 data-[state=active]:after:bg-accent whitespace-nowrap", className)} {...p}>
      {children}{count != null && <span className="ml-1.5 font-mono text-2xs text-faint">{count}</span>}
    </T.Trigger>
  );
}
