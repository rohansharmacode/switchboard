import * as React from "react";
import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/components/ui/cn";
import { tk } from "@/components/ui/tokens";

const buttonVariants = cva(
  [
    "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap border font-medium select-none",
    tk.radius,
    tk.focus,
    "transition-[background-color,border-color,color,filter] duration-150",
    "active:translate-y-px disabled:pointer-events-none disabled:opacity-45",
    "[&_svg]:size-[1.05em] [&_svg]:shrink-0",
  ].join(" "),
  {
    variants: {
      variant: {
        primary: cn(
          "border-transparent text-[var(--accent-ink,var(--canvas,var(--page)))] hover:brightness-110",
          tk.accentFill,
        ),
        secondary: cn("text-ink", tk.panel, tk.line, tk.hover),
        ghost: cn("border-transparent bg-transparent text-ink-2 hover:text-ink", tk.hover),
        danger: cn(tk.panel, tk.danger, tk.dangerLine, "hover:bg-[color-mix(in_oklab,var(--danger,var(--bad))_10%,var(--panel,var(--paper)))]"),
      },
      size: {
        sm: "h-8 px-3 text-small",
        md: "h-10 px-4 text-small",
        lg: "h-12 px-6 text-body",
        icon: "size-9",
      },
    },
    defaultVariants: { variant: "secondary", size: "md" },
  },
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "button";
  return <Comp data-slot="button" className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}

export { Button, buttonVariants };
