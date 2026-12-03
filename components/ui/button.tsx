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
    // Press: 120ms scale to .97, eased out. Reduced motion keeps colour changes only.
    "transition-[background-color,border-color,color,box-shadow,scale] duration-[120ms] ease-[cubic-bezier(.16,1,.3,1)]",
    "active:scale-[.97] motion-reduce:active:scale-100",
    "disabled:pointer-events-none disabled:opacity-45",
    "[&_svg]:size-[1.05em] [&_svg]:shrink-0",
  ].join(" "),
  {
    variants: {
      variant: {
        primary: "border-transparent bg-accent-strong text-accent-on hover:bg-[var(--accent-strong-hover)]",
        secondary: cn("text-ink hover:border-line-strong", tk.panel, tk.line, tk.hover),
        ghost: cn("border-transparent bg-transparent text-ink-2 hover:text-ink", tk.hover),
        danger: cn("hover:bg-danger-soft hover:border-danger/60", tk.panel, tk.danger, tk.dangerLine),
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
