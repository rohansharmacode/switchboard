import * as React from "react";
import { cn } from "@/components/ui/cn";

/** Shared field look for inputs and selects. */
export const fieldClass = [
  "h-10 w-full min-w-0 rounded-input border border-rule bg-paper px-3 text-small text-ink",
  "transition-[border-color,box-shadow] duration-150 placeholder:text-ink-3 hover:border-ink-3",
  "focus-visible:border-accent focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent-soft",
  "disabled:cursor-not-allowed disabled:bg-paper-2 disabled:opacity-60",
  "aria-invalid:border-bad aria-invalid:focus-visible:ring-bad-bg",
].join(" ");

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return <input type={type} data-slot="input" className={cn(fieldClass, className)} {...props} />;
}

export { Input };
