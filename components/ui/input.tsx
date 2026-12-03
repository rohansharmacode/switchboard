import * as React from "react";
import { cn } from "@/components/ui/cn";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-12 w-full min-w-0 border border-rule bg-paper px-4 text-body text-ink placeholder:text-ink-3 focus-visible:border-accent disabled:opacity-40 aria-invalid:border-bad",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
