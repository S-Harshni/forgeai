import * as TT from "@radix-ui/react-tooltip";

export const TooltipProvider = TT.Provider;
export function Tip({ content, children, side = "top" }) {
  if (!content) return children;
  return (
    <TT.Root delayDuration={200}>
      <TT.Trigger asChild>{children}</TT.Trigger>
      <TT.Portal>
        <TT.Content side={side} sideOffset={5} className="z-50 max-w-xs rounded border border-strong bg-raised px-2 py-1.5 text-xs text-fg shadow-lg shadow-black/40">
          {content}
        </TT.Content>
      </TT.Portal>
    </TT.Root>
  );
}
