"use client";

import * as React from "react";
import { Dialog as SheetPrimitive } from "radix-ui";
import { X } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { tk } from "@/components/ui/tokens";
import { copy } from "@/lib/copy";
import "./motion.css";

const Sheet = SheetPrimitive.Root;
const SheetTrigger = SheetPrimitive.Trigger;
const SheetClose = SheetPrimitive.Close;

function SheetContent({
  className,
  children,
  side = "right",
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Content> & { side?: "left" | "right" }) {
  return (
    <SheetPrimitive.Portal>
      <SheetPrimitive.Overlay className="sb-fade fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px]" />
      <SheetPrimitive.Content
        className={cn(
          "fixed inset-y-0 z-50 flex w-[min(640px,100vw)] flex-col overflow-y-auto text-ink shadow-[var(--shadow-pop)]",
          side === "right" ? "sb-slide right-0 border-l" : "sb-slide-left left-0 border-r",
          tk.panel,
          tk.line,
          className,
        )}
        {...props}
      >
        {children}
        <SheetPrimitive.Close
          className={cn("absolute top-4 right-4 grid size-8 place-items-center text-ink-2 transition-colors hover:text-ink", tk.radius, tk.hover, tk.focus)}
          aria-label={copy.states.close}
        >
          <X className="size-4" />
        </SheetPrimitive.Close>
      </SheetPrimitive.Content>
    </SheetPrimitive.Portal>
  );
}

function SheetHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("border-b px-6 py-5 pr-14", tk.line, className)} {...props} />;
}

function SheetTitle({ className, ...props }: React.ComponentProps<typeof SheetPrimitive.Title>) {
  return <SheetPrimitive.Title className={cn("text-lead font-semibold tracking-tight", className)} {...props} />;
}

function SheetDescription({ className, ...props }: React.ComponentProps<typeof SheetPrimitive.Description>) {
  return <SheetPrimitive.Description className={cn("text-body text-ink-2", className)} {...props} />;
}

export { Sheet, SheetTrigger, SheetClose, SheetContent, SheetHeader, SheetTitle, SheetDescription };
