"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CreditCard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TestModeBadge } from "@/components/shell/TestModeBadge";
import { mockControls } from "@/lib/api/index";
import { copy } from "@/lib/copy";

type Phase = "ready" | "paying" | "paid" | "failed";

function MockCheckout() {
  const pack = useSearchParams().get("pack");
  const [phase, setPhase] = useState<Phase>("ready");
  const text = copy.wallet.mockCheckout;

  async function pay() {
    if (!mockControls || !pack) return;
    setPhase("paying");
    try {
      await mockControls.completeTopup(pack);
      setPhase("paid");
    } catch {
      setPhase("failed");
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col overflow-hidden rounded-card border border-rule-soft bg-paper">
      <div className="flex items-center justify-between gap-4 border-b border-rule-soft bg-paper-3 px-6 py-3">
        <span className="inline-flex items-center gap-2 text-small font-semibold text-creem">
          <CreditCard aria-hidden className="size-4" />
          CREEM
        </span>
        <TestModeBadge />
      </div>
      <div className="flex flex-col items-start gap-4 p-6">
        <h1 className="text-title font-semibold tracking-tight">{text.title}</h1>
        <p className="text-body text-ink-2">{text.body}</p>
        {pack && (
          <p className="rounded-box border border-rule-soft bg-paper-3 px-3 py-1.5 font-mono text-small text-ink-2">{pack}</p>
        )}
        {!mockControls ? (
          <p role="alert" className="text-body text-bad">
            {text.liveMode}
          </p>
        ) : !pack ? (
          <p role="alert" className="text-body text-bad">
            {text.noPack}
          </p>
        ) : phase === "paid" ? (
          <p role="status" className="text-lead font-semibold text-good">
            {text.paid}
          </p>
        ) : (
          <>
            <Button variant="primary" size="lg" className="w-full" disabled={phase === "paying"} onClick={() => void pay()}>
              {phase === "paying" ? text.paying : text.pay}
            </Button>
            {phase === "failed" && (
              <p role="alert" className="text-body text-bad">
                {text.failed}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function MockCheckoutPage() {
  return (
    <Suspense>
      <MockCheckout />
    </Suspense>
  );
}
