import * as S from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/** options: [{value,label}] */
export function Select({ value, onChange, options, className, label, triggerClass }) {
  return (
    <S.Root value={value} onValueChange={onChange}>
      <S.Trigger aria-label={label} className={cn("inline-flex h-8 items-center gap-2 rounded border border-strong bg-panel px-2.5 text-sm hover:bg-hover focus:outline-none focus:ring-2 focus:ring-accent/20", triggerClass)}>
        {label && <span className="text-faint text-xs">{label}</span>}
        <S.Value />
        <S.Icon><ChevronDown className="size-3.5 text-faint" /></S.Icon>
      </S.Trigger>
      <S.Portal>
        <S.Content position="popper" sideOffset={4} className={cn("z-50 min-w-[var(--radix-select-trigger-width)] max-h-80 overflow-hidden rounded border border-strong bg-raised p-1 shadow-xl shadow-black/40", className)}>
          <S.Viewport>
            {options.map((o) => (
              <S.Item key={o.value} value={o.value} className="relative flex h-7 cursor-pointer select-none items-center rounded pl-6 pr-2 text-sm outline-none data-[highlighted]:bg-hover">
                <S.ItemIndicator className="absolute left-1.5"><Check className="size-3.5 text-accent" /></S.ItemIndicator>
                <S.ItemText>{o.label}</S.ItemText>
              </S.Item>
            ))}
          </S.Viewport>
        </S.Content>
      </S.Portal>
    </S.Root>
  );
}
