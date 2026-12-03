import type { LlmCall } from "@/lib/api/types";
import { copy } from "@/lib/copy";
import { usd } from "./format";

const v = copy.verda;

/** Second line on an llm event: where it ran, then model, latency, tokens and cost when the event carries them. */
export function LlmCallLine({ llm }: { llm?: LlmCall }) {
  return (
    <span data-testid="llm-call" className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-micro text-ink-3">
      <span className="text-ink-2">{v.label}</span>
      {llm && (
        <>
          <span title={v.call.model}>{llm.model}</span>
          <span title={v.call.latency} className="num">
            {v.call.latencyValue(llm.latency_ms)}
          </span>
          <span title={v.call.tokens} className="num">
            {v.call.tokensValue(llm.tokens)}
          </span>
          <span title={v.call.cost} className="num text-ink-2">
            {usd(llm.cost_usd)}
          </span>
        </>
      )}
    </span>
  );
}
