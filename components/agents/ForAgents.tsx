"use client";

import { useState } from "react";
import { Panel } from "@/components/wallet/Panel";
import { cn } from "@/lib/utils";

const DEFAULT_ORIGIN = "https://switchboard-five-iota.vercel.app";

const stepsFor = (ORIGIN: string) => [
  { label: "1. Get a key (wallet starts at 0 credits)", cmd: `curl -X POST ${ORIGIN}/api/agent/v1/keys -H 'content-type: application/json' -d '{"name":"my-agent"}'` },
  { label: "2. Start a campaign (402 + CREEM test checkout_url when empty)", cmd: `curl -X POST ${ORIGIN}/api/agent/v1/campaigns -H "Authorization: Bearer $SB_AGENT_KEY" -H 'content-type: application/json' -d '{"product_url":"https://creem.io"}'` },
  { label: "3. Poll results and credits spent", cmd: `curl ${ORIGIN}/api/agent/v1/campaigns/$CAMPAIGN_ID -H "Authorization: Bearer $SB_AGENT_KEY"` },
];

/** Shows outside AI agents how to run Switchboard with their own key and prepaid credit wallet. */
export function ForAgents({ className }: { className?: string }) {
  const [copied, setCopied] = useState<number | null>(null);
  const steps = stepsFor(DEFAULT_ORIGIN);
  return (
    <Panel id="for-agents-title" title="For AI agents" hint="Each API key has its own prepaid wallet. Every step is billed in credits. An empty wallet returns 402 with a CREEM top-up link." className={cn(className)}>
      <ol className="flex flex-col gap-3 p-4">
        {steps.map((s, i) => (
          <li key={s.label} className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-3">
              <span className="text-label text-ink-2">{s.label}</span>
              <button
                type="button"
                className="text-label text-ink-3 hover:text-ink"
                onClick={() => {
                  void navigator.clipboard?.writeText(s.cmd);
                  setCopied(i);
                }}
              >
                {copied === i ? "Copied" : "Copy"}
              </button>
            </div>
            <pre className="overflow-x-auto rounded-[var(--radius,8px)] border border-rule-soft px-3 py-2 font-mono text-label text-ink">{s.cmd}</pre>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
