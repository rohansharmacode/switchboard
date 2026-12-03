"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CreditCard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TestModeBadge } from "@/components/shell/TestModeBadge";
import { money } from "@/components/wallet/money";
import { useKnownPacks } from "@/components/wallet/packs";
import { mockControls } from "@/lib/api/index";
import { copy } from "@/lib/copy";

type Phase = "ready" | "paying" | "paid" | "failed";

function MockCheckout() {
  const pack = useSearchParams().get("pack");
  const [phase, setPhase] = useState<Phase>("ready");
  const text = copy.wallet.mockCheckout;
  const o = copy.wallet.checkout;
  const known = useKnownPacks().find((p) => p.id === pack);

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
    <div className="mx-auto flex w-full max-w-xl flex-col rounded-[var(--radius,8px)] border border-rule-soft bg-paper">
      <div className="flex items-center justify-between gap-4 border-b border-rule-soft px-4 py-3">
        <span className="inline-flex items-center gap-2 font-mono text-micro font-medium tracking-wide text-ink-2 uppercase">
          <CreditCard aria-hidden className="size-4" />
          CREEM
        </span>
        <TestModeBadge />
      </div>
      <div className="flex flex-col gap-1 border-b border-rule-soft px-4 py-4">
        <h1 className="text-title font-semibold tracking-tight">{text.title}</h1>
        <p className="text-small text-ink-2">{text.body}</p>
      </div>
      {pack && (
        <dl className="grid grid-cols-[auto_1fr] border-b border-rule-soft text-small">
          <dt className="mono-label border-b border-rule-faint px-4 py-2">{o.pack}</dt>
          <dd className="border-b border-rule-faint px-4 py-2 text-right font-mono text-ink">{pack}</dd>
          {known ? (
            <>
              <dt className="mono-label border-b border-rule-faint px-4 py-2">{o.credits}</dt>
              <dd className="num border-b border-rule-faint px-4 py-2 text-right font-mono font-semibold text-ink">{known.credits}</dd>
              <dt className="mono-label border-b border-rule-faint px-4 py-2">{o.price}</dt>
              <dd className="num border-b border-rule-faint px-4 py-2 text-right font-mono font-semibold text-ink">{money(known.price)}</dd>
            </>
          ) : null}
          <dt className="mono-label px-4 py-2">{o.provider}</dt>
          <dd className="px-4 py-2 text-right text-ink-2">{o.providerValue}</dd>
        </dl>
      )}
      <div className="flex flex-col items-stretch gap-3 p-4">
        {!mockControls ? (
          <p role="alert" className="text-body text-bad">
            {text.liveMode}
          </p>
        ) : !pack ? (
          <p role="alert" className="text-body text-bad">
            {text.noPack}
          </p>
        ) : phase === "paid" ? (
          <p role="status" className="text-lead font-semibold text-accent">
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
