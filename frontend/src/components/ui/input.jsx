import { forwardRef } from "react";
import { cn } from "@/lib/utils";

export const Input = forwardRef(({ className, ...p }, ref) => (
  <input ref={ref} className={cn("h-8 w-full rounded border border-strong bg-panel px-2.5 text-sm placeholder:text-faint focus:border-accent/60 focus:outline-none focus:ring-2 focus:ring-accent/20", className)} {...p} />
));
export const Textarea = forwardRef(({ className, ...p }, ref) => (
  <textarea ref={ref} className={cn("w-full rounded border border-strong bg-panel px-2.5 py-2 text-sm leading-relaxed placeholder:text-faint focus:border-accent/60 focus:outline-none focus:ring-2 focus:ring-accent/20", className)} {...p} />
));
Input.displayName = "Input"; Textarea.displayName = "Textarea";
