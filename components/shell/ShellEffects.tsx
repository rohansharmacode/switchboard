"use client";

import { Suspense, useEffect } from "react";
import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";
import { toast, Toaster } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/tooltip";
import { payment } from "@/lib/api/payment";
import { copy } from "@/lib/copy";
import { CommandPalette } from "./CommandPalette";

/** Client chrome that lives once per app: tooltips, motion policy, toasts, palette. */
export function ShellChrome({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <TooltipProvider delayDuration={150}>{children}</TooltipProvider>
    </MotionConfig>
  );
}

/** Toasts and palette. Rendered inside the query provider. */
export function ShellOverlays() {
  useEffect(
    () =>
      payment.onPaid(() =>
        toast({ tone: "success", title: copy.toast.paymentResumed, body: copy.toast.paymentResumedBody }),
      ),
    [],
  );
  return (
    <>
      <Suspense fallback={null}>
        <CommandPalette />
      </Suspense>
      <Toaster />
    </>
  );
}
