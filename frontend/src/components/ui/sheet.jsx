import * as D from "@radix-ui/react-dialog";
import { Drawer } from "vaul";
import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

const useNarrow = () => {
  const [n, set] = useState(() => typeof window !== "undefined" && window.innerWidth < 768);
  useEffect(() => { const f = () => set(window.innerWidth < 768); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f); }, []);
  return n;
};

/** Side panel on desktop (Radix Dialog), bottom drawer on phones (Vaul). Focus-trapped, Esc closes. */
export function Sheet({ open, onOpenChange, title, description, children, width = "max-w-2xl" }) {
  const narrow = useNarrow();
  if (narrow) {
    return (
      <Drawer.Root open={open} onOpenChange={onOpenChange}>
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 z-40 bg-black/60" />
          <Drawer.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[88vh] flex-col rounded-t-lg border-t border-strong bg-panel">
            <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-strong" />
            <div className="px-4 pt-3 pb-2 border-b"><Drawer.Title className="text-sm font-semibold">{title}</Drawer.Title>
              {description && <Drawer.Description className="text-xs text-muted mt-0.5">{description}</Drawer.Description>}</div>
            <div className="overflow-y-auto p-4">{children}</div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    );
  }
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 bg-black/55 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <D.Content className={cn("fixed right-0 top-0 z-50 flex h-full w-full flex-col border-l border-strong bg-panel shadow-2xl shadow-black/60 animate-slide-in", width)}>
          <div className="flex items-start justify-between gap-4 border-b px-5 py-3.5">
            <div className="min-w-0"><D.Title className="text-sm font-semibold leading-snug">{title}</D.Title>
              {description ? <D.Description className="mt-0.5 text-xs text-muted">{description}</D.Description> : <D.Description className="sr-only">Details</D.Description>}</div>
            <D.Close className="rounded p-1 text-muted hover:bg-hover hover:text-fg" aria-label="Close"><X className="size-4" /></D.Close>
          </div>
          <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

export function Modal({ open, onOpenChange, title, description, children, footer }) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-40 bg-black/60" />
        <D.Content className="fixed left-1/2 top-[18%] z-50 w-[min(520px,calc(100%-32px))] -translate-x-1/2 rounded-lg border border-strong bg-panel shadow-2xl shadow-black/60">
          <div className="border-b px-5 py-3.5"><D.Title className="text-sm font-semibold">{title}</D.Title>
            {description && <D.Description className="mt-1 text-xs text-muted">{description}</D.Description>}</div>
          <div className="px-5 py-4 text-sm">{children}</div>
          {footer && <div className="flex justify-end gap-2 border-t px-5 py-3">{footer}</div>}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
