"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import type { Pack, PaymentRequired } from "@/lib/api/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { TestModeBadge } from "@/components/shell/TestModeBadge";
import { cn } from "@/components/ui/cn";
import { copy } from "@/lib/copy";

const nf = new Intl.NumberFormat("en-US");

function money(p: Pack["price"]) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: p.currency }).format(p.amount / 100);
}

export type PaymentPanelProps = PaymentRequired & {
  /** True after checkout opened, until the wallet shows the top-up. */
  waiting?: boolean;
  /** Called when the user opens CREEM checkout. */
  onTopUp?: (pack: Pack | undefined) => void;
  /** Mock mode only: pretend the payment arrived. */
  onSimulatePay?: () => void;
  /** CREEM test mode. Shows the TEST MODE badge. Defaults to true. */
  testMode?: boolean;
  /** Checkout did not open. Shows an error with the retry button. */
  failed?: boolean;
  /** Render the title as a Radix dialog title. */
  asDialog?: boolean;
  /** Payment arrived and the run is resuming. */
  resumed?: boolean;
};

function Steps({ current }: { current: 1 | 2 | 3 }) {
  const labels = [copy.payment.steps.choose, copy.payment.steps.pay, copy.payment.steps.resumed];
  return (
    <ol aria-label={copy.payment.stepsLabel} className="flex items-center gap-2 px-6 pt-5">
      {labels.map((label, i) => {
        const n = i + 1;
        const done = n < current;
        const on = n === current;
        return (
          <li key={label} aria-current={on ? "step" : undefined} className="flex flex-1 items-center gap-2">
            <span
              className={cn(
                "grid size-6 shrink-0 place-items-center rounded-full border font-mono text-label font-semibold transition-colors",
                done && "border-good bg-good text-white",
                on && "border-accent bg-accent text-white",
                !done && !on && "border-rule bg-paper text-ink-3",
              )}
            >
              {done ? <Check aria-hidden className="size-3.5" strokeWidth={3} /> : n}
            </span>
            <span className={cn("text-small whitespace-nowrap", on ? "font-semibold text-ink" : "text-ink-2")}>{label}</span>
            {n < labels.length && (
              <span aria-hidden className={cn("h-px flex-1 transition-colors", done ? "bg-good" : "bg-rule-soft")} />
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** The 402 top-up content. Presentational: no fetching. */
export function PaymentPanel({
  balance,
  required,
  checkout_url,
  packs,
  waiting = false,
  onTopUp,
  onSimulatePay,
  testMode = true,
  failed = false,
  asDialog = false,
  resumed = false,
}: PaymentPanelProps) {
  const [packId, setPackId] = useState(packs[0]?.id);
  const pack = packs.find((p) => p.id === packId);
  const short = Math.max(0, required - balance);
  const Title = asDialog ? DialogTitle : "h2";
  const Desc = asDialog ? DialogDescription : "p";

  return (
    <div className="glass-solid flex flex-col">
      <div className="flex items-center justify-between gap-4 border-b border-rule-soft px-6 py-4 pr-14">
        <span className="label text-creem">{copy.payment.needed}</span>
        {testMode && <TestModeBadge />}
      </div>

      <Steps current={resumed ? 3 : waiting ? 2 : 1} />

      <div className="flex flex-col gap-2 px-6 pt-6">
        <Title className="text-title font-medium">{copy.payment.heading}</Title>
        <Desc className="text-body text-ink-2">
          {copy.payment.explainer(nf.format(required))}
        </Desc>
      </div>

      <dl className="mx-6 mt-6 grid grid-cols-3 gap-3">
        <div className="glass-inner flex flex-col gap-2 p-4">
          <dt className="label">{copy.payment.balanceLabel}</dt>
          <dd className="num font-mono text-stat font-medium">{nf.format(balance)}</dd>
        </div>
        <div className="glass-inner flex flex-col gap-2 p-4">
          <dt className="label">{copy.payment.requiredLabel}</dt>
          <dd className="num font-mono text-stat font-medium">{nf.format(required)}</dd>
        </div>
        <div className="glass-inner flex flex-col gap-2 p-4">
          <dt className="label text-bad">{copy.payment.shortByLabel}</dt>
          <dd className="num font-mono text-stat font-medium text-bad">{nf.format(short)}</dd>
        </div>
      </dl>

      {packs.length === 0 ? (
        <p className="mx-6 mt-6 rounded-card border border-dashed border-rule px-4 py-5 text-body text-ink-2">
          {copy.payment.noPacks}
        </p>
      ) : (
        <fieldset className="mx-6 mt-6" disabled={waiting}>
          <legend className="label mb-2">{copy.payment.packLegend}</legend>
          <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${packs.length}, 1fr)` }}>
            {packs.map((p, i) => {
              const on = p.id === packId;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setPackId(p.id)}
                  className={cn(
                    "flex flex-col items-start gap-1 rounded-card border border-rule-soft bg-paper p-4 text-left disabled:opacity-50",
                    i === 0 && "col-start-1",
                    on ? "border-accent bg-[#eff6ff] outline-1 -outline-offset-2 outline-accent outline-solid" : "hover:border-rule hover:bg-paper-3",
                  )}
                >
                  <span className="num font-mono text-lead font-semibold">{copy.payment.packCredits(nf.format(p.credits))}</span>
                  <span className="num font-mono text-small text-ink-2">{money(p.price)}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      {failed && (
        <p role="alert" className="mx-6 mt-6 rounded-card border border-bad/30 bg-[#fef2f2] px-4 py-3 text-body text-bad">
          {copy.wallet.topUpFailed}
        </p>
      )}

      <div className="mt-6 flex items-center gap-4 border-t border-rule-soft px-6 py-5">
        {waiting ? (
          <div role="status" className="flex flex-col gap-0.5">
            <p className="flex items-center gap-3 text-lead font-semibold whitespace-nowrap">
              <span aria-hidden className="sb-blink size-2.5 rounded-full bg-creem" />
              {resumed ? copy.payment.paid : copy.payment.waiting}
            </p>
            <p className="text-small text-ink-2">{copy.payment.waitingHelp}</p>
          </div>
        ) : (
          <Button asChild variant="primary" size="lg">
            <a href={checkout_url} target="_blank" rel="noopener noreferrer" onClick={() => onTopUp?.(pack)}>
              {copy.payment.topUpWithCreem}
            </a>
          </Button>
        )}
        {onSimulatePay && (
          <Button variant="ghost" size="sm" className="ml-auto" onClick={onSimulatePay}>
            {copy.payment.simulate}
          </Button>
        )}
      </div>
    </div>
  );
}

type PaymentDialogProps = PaymentPanelProps & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function PaymentDialog({ open, onOpenChange, ...panel }: PaymentDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-0 bg-transparent">
        <PaymentPanel {...panel} asDialog />
      </DialogContent>
    </Dialog>
  );
}
