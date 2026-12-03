import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/components/ui/cn";
import { tk } from "@/components/ui/tokens";

/**
 * Status badge on the one radius. One accent (green) plus red for bad and amber for warning.
 * good and creem are kept as variant names for callers and both use the accent.
 */
const badgeVariants = cva(
  cn(
    "inline-flex h-6 items-center gap-1.5 border px-2 font-sans text-label font-medium leading-none whitespace-nowrap [&_svg]:size-3.5 [&_svg]:shrink-0",
    tk.radius,
  ),
  {
    variants: {
      variant: {
        outline: cn("text-ink-2", tk.sunken, tk.line),
        solid: cn("border-transparent text-[var(--accent-ink,var(--canvas,var(--page)))]", tk.accentFill),
        accent: cn(tk.accentText, tk.accentSoft, tk.accentLine),
        good: cn(tk.accentText, tk.accentSoft, tk.accentLine),
        creem: cn(tk.accentText, tk.accentSoft, tk.accentLine),
        bad: cn(tk.danger, tk.dangerSoft, tk.dangerLine),
        warn: cn(tk.warn, tk.warnSoft, tk.warnLine),
      },
    },
    defaultVariants: { variant: "outline" },
  },
);

function Badge({ className, variant, ...props }: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return (
    <span
      data-slot="badge"
      data-variant={variant ?? "outline"}
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  );
}

export { Badge, badgeVariants };
