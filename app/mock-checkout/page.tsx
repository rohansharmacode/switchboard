"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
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
    <div className="mx-auto flex max-w-xl flex-col items-start gap-6 border border-rule p-8">
      <TestModeBadge />
      <h1 className="text-title font-semibold">{text.title}</h1>
      <p className="text-body text-ink-2">{text.body}</p>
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
          <Button variant="primary" size="lg" disabled={phase === "paying"} onClick={() => void pay()}>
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
  );
}

export default function MockCheckoutPage() {
  return (
    <Suspense>
      <MockCheckout />
    </Suspense>
  );
}
