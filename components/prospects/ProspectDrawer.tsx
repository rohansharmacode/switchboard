"use client";

import Link from "next/link";
import { ExternalLink } from "lucide-react";
import type { Competitor, Prospect } from "@/lib/api/types";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { formatDate } from "@/components/competitors/format";
import { copy } from "@/lib/copy";
import { ScoreBar } from "./ScoreBar";
import { StatusBadge } from "./StatusBadge";

const d = copy.prospects.drawer;

function findTrigger(competitors: Competitor[] | undefined, triggerId: string | null | undefined) {
  if (!triggerId || !competitors) return null;
  for (const c of competitors) {
    const t = c.triggers.find((x) => x.id === triggerId);
    if (t) return { competitor: c.name, trigger: t };
  }
  return null;
}

type Props = {
  prospect: Prospect | null;
  competitors: Competitor[] | undefined;
  campaignId: string;
  onClose: () => void;
};

export function ProspectDrawer({ prospect, competitors, campaignId, onClose }: Props) {
  const linked = findTrigger(competitors, prospect?.trigger_id);
  return (
    <Sheet open={prospect !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent>
        {prospect && (
          <>
            <SheetHeader>
              <SheetTitle>{prospect.company}</SheetTitle>
              <SheetDescription>
                <span className="font-mono">{prospect.domain}</span> · {prospect.competitor_used}
              </SheetDescription>
              <div className="mt-4 flex items-center gap-6">
                <ScoreBar score={prospect.intent_score} />
                <StatusBadge status={prospect.status} />
              </div>
              {linked && (
                <p className="mt-4 text-body text-ink-2">
                  <span className="label mr-2">{d.triggerLine}</span>
                  {linked.competitor}: {copy.competitors.triggerTypes[linked.trigger.type]}, {linked.trigger.magnitude_text}
                </p>
              )}
              {prospect.status === "unqualified" && (
                <p className="mt-3 font-mono text-small text-ink-2">{copy.prospects.refunded(prospect.credits_refunded)}</p>
              )}
            </SheetHeader>

            <div className="flex flex-1 flex-col gap-8 px-6 py-6">
              <section>
                <h3 className="label mb-3">{d.evidence}</h3>
                {prospect.evidence.length === 0 ? (
                  <p className="text-body text-ink-2">{d.noEvidence}</p>
                ) : (
                  <ul className="divide-y divide-rule-soft border border-rule">
                    {prospect.evidence.map((e, i) => (
                      <li key={e.id ?? i} className="flex flex-col gap-2 p-4">
                        <div className="flex items-center justify-between gap-4 font-mono text-small text-ink-2">
                          <span className="uppercase tracking-[0.08em]">{d.evidenceKinds[e.kind]}</span>
                          <span>{formatDate(e.acquired_at)}</span>
                        </div>
                        <blockquote className="text-body">&ldquo;{e.quote}&rdquo;</blockquote>
                        <a
                          href={e.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-small text-accent underline underline-offset-2"
                        >
                          {d.openSource}
                          <ExternalLink className="size-3.5" />
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section>
                <h3 className="label mb-3">{d.techHistory}</h3>
                {prospect.tech.length === 0 ? (
                  <p className="text-body text-ink-2">{d.noTech}</p>
                ) : (
                  <table className="w-full border border-rule text-body">
                    <thead>
                      <tr className="border-b border-rule text-left">
                        <th className="label px-4 py-2 font-normal">{d.techHistory}</th>
                        <th className="label px-4 py-2 font-normal">{d.firstSeen}</th>
                        <th className="label px-4 py-2 font-normal">{d.lastSeen}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-rule-soft">
                      {prospect.tech.map((t) => (
                        <tr key={t.name}>
                          <td className="px-4 py-2 font-medium">{t.name}</td>
                          <td className="px-4 py-2 font-mono text-small">{formatDate(t.first_seen)}</td>
                          <td className="px-4 py-2 font-mono text-small">{formatDate(t.last_seen)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>
            </div>

            <div className="sticky bottom-0 border-t border-rule bg-paper px-6 py-4">
              <Button asChild variant="primary" size="lg" className="w-full">
                <Link href={`/c/${campaignId}/outreach`}>{copy.prospects.reviewOutreach}</Link>
              </Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
