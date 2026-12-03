import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { fieldClass } from "@/components/ui/input";

/** Native select with the field look. Native keeps keyboard and mobile pickers working for free. */
function Select({ className, children, ...props }: React.ComponentProps<"select">) {
  return (
    <span data-slot="select" className={cn("relative inline-flex w-full", className)}>
      <select className={cn(fieldClass, "appearance-none pr-9")} {...props}>
        {children}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink-3" />
    </span>
  );
}

export { Select };
