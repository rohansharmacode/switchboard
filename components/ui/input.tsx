import * as React from "react";
import { cn } from "@/components/ui/cn";
import { tk } from "@/components/ui/tokens";

/** Shared field look for inputs and selects. */
export const fieldClass = cn(
  "h-10 w-full min-w-0 border px-3 text-small text-ink placeholder:text-ink-2/70",
  tk.radius,
  tk.panel,
  tk.lineStrong,
  "transition-[border-color,box-shadow] duration-150 hover:border-[var(--ink-2)]",
  "focus-visible:border-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_oklab,var(--accent)_30%,transparent)]",
  "disabled:cursor-not-allowed disabled:opacity-60",
  "aria-invalid:border-[var(--danger,var(--bad))]",
);

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return <input type={type} data-slot="input" className={cn(fieldClass, className)} {...props} />;
}

export { Input };
