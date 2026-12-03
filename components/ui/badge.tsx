import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/components/ui/cn";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 border px-2 py-1 font-mono text-label uppercase leading-none tracking-[0.08em] whitespace-nowrap",
  {
    variants: {
      variant: {
        outline: "border-rule text-ink",
        solid: "border-ink bg-ink text-paper",
        accent: "border-accent text-accent",
        good: "border-good text-good",
        bad: "border-bad text-bad",
        warn: "border-warn bg-warn-bg text-warn",
        creem: "border-creem text-creem",
      },
    },
    defaultVariants: { variant: "outline" },
  },
);

function Badge({ className, variant, ...props }: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
