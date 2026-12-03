"use client";

import { useEffect, useRef, useState } from "react";
import { mockControls } from "@/lib/api/index";
import type { PaymentRequired } from "@/lib/api/types";
import { usePayment } from "@/lib/api/payment";
import { PaymentDialog } from "./PaymentDialog";
import { rememberPacks } from "./packs";
import { useCheckout } from "./useCheckout";

/** Mounted once inside Providers. Shows the 402 dialog and runs the CREEM top-up flow. */
export function PaymentHost() {
  const state = usePayment();
  // The inner part unmounts when the dialog closes, which resets its waiting state.
  return state.payment ? <HostDialog state={state} payment={state.payment} /> : null;
}

type PaymentState = ReturnType<typeof usePayment>;

function HostDialog({ state, payment }: { state: PaymentState; payment: PaymentRequired }) {
  const { start, failed } = useCheckout();
  const [opened, setOpened] = useState(false);
  const lastPack = useRef<string | undefined>(undefined);
  const { open, cancel } = state;

  useEffect(() => {
    rememberPacks(payment.packs);
  }, [payment]);

  const shown = state.balance !== null ? { ...payment, balance: state.balance } : payment;
  const waiting = opened || state.status === "resuming";

  return (
    // Capture phase: the dialog anchor would open the 402 checkout_url itself.
    // The top-up mutation opens the per-pack URL instead.
    <div
      onClickCapture={(e) => {
        if ((e.target as HTMLElement).closest("a[target=_blank]")) e.preventDefault();
      }}
    >
      <PaymentDialog
        {...shown}
        open={open}
        onOpenChange={(next) => {
          if (!next) cancel();
        }}
        waiting={waiting}
        resumed={state.status === "resuming"}
        failed={failed}
        onTopUp={(pack) => {
          lastPack.current = pack?.id;
          setOpened(true);
          void start(pack?.id ?? payment.packs[0]?.id).then((ok) => {
            if (!ok) setOpened(false);
          });
        }}
        onSimulatePay={
          mockControls
            ? () => {
                const id = lastPack.current ?? payment.packs[0]?.id;
                if (id) void mockControls?.completeTopup(id);
              }
            : undefined
        }
      />
    </div>
  );
}
