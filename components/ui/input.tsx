import * as React from "react";
import { cn } from "@/components/ui/cn";
import { tk } from "@/components/ui/tokens";

/** Shared field look for inputs and selects. Focus grows a soft accent ring over 120ms. */
export const fieldClass = cn(
  "h-10 w-full min-w-0 border px-3 text-small text-ink placeholder:text-ink-3",
  tk.radius,
  tk.panel,
  tk.line,
  "transition-[border-color,box-shadow] duration-[120ms] ease-[cubic-bezier(.16,1,.3,1)] hover:border-line-strong",
  "outline-none focus-visible:border-accent focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/25",
  "disabled:cursor-not-allowed disabled:opacity-60",
  "aria-invalid:border-danger aria-invalid:focus-visible:ring-danger/25",
);

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return <input type={type} data-slot="input" className={cn(fieldClass, className)} {...props} />;
}

export { Input };
