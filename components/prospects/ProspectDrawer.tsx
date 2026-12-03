"use client";

import Link from "next/link";
import {
  AtSign,
  Briefcase,
  ExternalLink,
  FileQuestion,
  ListOrdered,
  MessageSquareWarning,
  Star,
  type LucideIcon,
} from "lucide-react";
import type { Competitor, Evidence, Prospect } from "@/lib/api/types";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DiffView } from "@/components/competitors/BeforeAfter";
import { formatDate, hostOf, triggerDate } from "@/components/competitors/format";
import { Initials, TriggerPill } from "@/components/competitors/meta";
import { copy } from "@/lib/copy";
import { ScoreBar } from "./ScoreBar";
import { StatusBadge } from "./StatusBadge";

const d = copy.prospects.drawer;
const more = copy.prospects.drawerMore;
const tabs = copy.prospects.drawerTabs;

const KIND_ICON: Record<Evidence["kind"], LucideIcon> = {
  review: Star,
  alternatives_post: ListOrdered,
  job_ad: Briefcase,
  complaint: MessageSquareWarning,
  social: AtSign,
  other: FileQuestion,
};

function findTrigger(competitors: Competitor[] | undefined, triggerId: string | null | undefined) {
  if (!triggerId || !competitors) return null;
  for (const c of competitors) {
    const t = c.triggers.find((x) => x.id === triggerId);
    if (t) return { competitor: c, trigger: t };
  }
  return null;
}

function TabLabel({ label, count }: { label: string; count?: number }) {
  return (
    <>
      <span>{label}</span>
      {count !== undefined && <span className="num ml-1.5 font-mono text-ink-3">{count}</span>}
    </>
  );
}

function EvidenceTimeline({ evidence }: { evidence: Evidence[] }) {
  const sorted = [...evidence].sort((a, b) => Date.parse(b.acquired_at) - Date.parse(a.acquired_at));
  return (
    <ol className="relative flex flex-col">
      <span aria-hidden className="absolute top-4 bottom-4 left-[17px] w-px bg-rule-soft" />
      {sorted.map((e, i) => {
        const Icon = KIND_ICON[e.kind];
        const host = hostOf(e.url);
        return (
          <li key={e.id ?? i} className="relative flex gap-4 pb-5 last:pb-0">
            <span className="relative z-10 grid size-9 shrink-0 place-items-center rounded-box border border-rule-soft bg-paper text-ink-2">
              <Icon aria-hidden className="size-4" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-2 rounded-card border border-rule-soft bg-paper p-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-small font-semibold">{d.evidenceKinds[e.kind]}</span>
                <time dateTime={e.acquired_at} className="num font-mono text-label text-ink-2">
                  {formatDate(e.acquired_at)}
                </time>
              </div>
              {e.quote ? (
                <blockquote className="border-l-2 border-rule pl-3 text-body leading-snug">&ldquo;{e.quote}&rdquo;</blockquote>
              ) : (
                <p className="text-body text-ink-2">BuiltWith detected competitor technology on this domain. See the technology history for dates.</p>
              )}
              <a
                href={e.url}
                target="_blank"
                rel="noreferrer"
                aria-label={more.sourceLink(host)}
                className="inline-flex w-fit items-center gap-1.5 font-mono text-label text-accent underline-offset-4 hover:underline"
              >
                <span aria-hidden>{d.openSource}:</span> {host}
                <ExternalLink aria-hidden className="size-3.5" />
              </a>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function TechHistory({ tech }: { tech: Prospect["tech"] }) {
  const start = Math.min(...tech.map((t) => Date.parse(t.first_seen)));
  const end = Math.max(...tech.map((t) => Date.parse(t.last_seen)));
  const span = Math.max(1, end - start);
  return (
    <ul className="flex flex-col divide-y divide-rule-soft rounded-card border border-rule-soft">
      {tech.map((t) => {
        const a = ((Date.parse(t.first_seen) - start) / span) * 100;
        const b = ((Date.parse(t.last_seen) - start) / span) * 100;
        return (
          <li key={t.name} className="flex flex-col gap-2 px-4 py-3">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-body font-semibold">{t.name}</span>
              <span className="num font-mono text-label text-ink-2">
                {more.techSpan(formatDate(t.first_seen), formatDate(t.last_seen))}
              </span>
            </div>
            <div className="relative h-2 rounded-full bg-paper-2 ring-1 ring-rule-soft ring-inset">
              <span
                className="absolute inset-y-0 rounded-full bg-builtwith/70"
                style={{ left: `${a}%`, width: `${Math.max(1.5, b - a)}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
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
      <SheetContent className="w-[min(720px,100vw)] bg-paper-3">
        {prospect && (
          <>
            <SheetHeader className="bg-paper">
              <div className="flex items-center gap-4">
                <Initials name={prospect.company} size="lg" />
                <div className="min-w-0">
                  <SheetTitle className="leading-tight">{prospect.company}</SheetTitle>
                  <SheetDescription className="mt-0.5 flex flex-wrap items-center gap-x-3">
                    <span className="font-mono text-small">{prospect.domain}</span>
                    <span className="text-small">{prospect.competitor_used}</span>
                  </SheetDescription>
                </div>
              </div>
              <dl className="mt-5 grid grid-cols-3 divide-x divide-rule-soft rounded-card border border-rule-soft">
                <div className="flex flex-col gap-1.5 px-4 py-3">
                  <dt className="label">{more.intent}</dt>
                  <dd>
                    <ScoreBar score={prospect.intent_score} />
                  </dd>
                </div>
                <div className="flex flex-col items-start gap-1.5 px-4 py-3">
                  <dt className="label">{more.status}</dt>
                  <dd className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={prospect.status} />
                  </dd>
                </div>
                <div className="flex flex-col gap-1.5 px-4 py-3">
                  <dt className="label">{more.sources}</dt>
                  <dd className="num font-mono text-body font-medium">{prospect.evidence.length}</dd>
                </div>
              </dl>
              {prospect.status === "unqualified" && (
                <p className="mt-3 font-mono text-small text-good">{copy.prospects.refunded(prospect.credits_refunded)}</p>
              )}
              {prospect.qualification_reason && (
                <div className="mt-3 rounded-card border border-rule-soft bg-paper-3 px-4 py-3">
                  <span className="label">Fit assessment</span>
                  <p className="mt-1 text-body text-ink-2">{prospect.qualification_reason}</p>
                </div>
              )}
            </SheetHeader>

            <Tabs defaultValue="evidence" className="flex flex-1 flex-col px-6 py-5">
              <TabsList className="self-start">
                <TabsTrigger value="evidence">
                  <TabLabel label={tabs.evidence} count={prospect.evidence.length} />
                </TabsTrigger>
                <TabsTrigger value="tech">
                  <TabLabel label={tabs.tech} count={prospect.tech.length} />
                </TabsTrigger>
                <TabsTrigger value="trigger">
                  <TabLabel label={tabs.trigger} />
                </TabsTrigger>
              </TabsList>

              <TabsContent value="evidence" className="pt-5">
                {prospect.evidence.length === 0 ? (
                  <p className="text-body text-ink-2">{d.noEvidence}</p>
                ) : (
                  <>
                    <p className="label mb-3">{more.newestFirst}</p>
                    <EvidenceTimeline evidence={prospect.evidence} />
                  </>
                )}
              </TabsContent>

              <TabsContent value="tech" className="pt-5">
                {prospect.tech.length === 0 ? <p className="text-body text-ink-2">{d.noTech}</p> : <TechHistory tech={prospect.tech} />}
              </TabsContent>

              <TabsContent value="trigger" className="pt-5">
                {linked ? (
                  <div className="overflow-hidden rounded-card border border-rule-soft bg-paper">
                    <div className="flex flex-wrap items-center gap-3 border-b border-rule-soft px-5 py-3">
                      <Initials name={linked.competitor.name} size="sm" />
                      <span className="text-small font-semibold">{linked.competitor.name}</span>
                      <TriggerPill type={linked.trigger.type} />
                      <time
                        dateTime={triggerDate(linked.trigger).toISOString()}
                        className="num ml-auto font-mono text-label text-ink-2"
                      >
                        {formatDate(triggerDate(linked.trigger))}
                      </time>
                    </div>
                    <p className="border-b border-rule-soft px-5 py-3 text-body font-semibold">{linked.trigger.magnitude_text}</p>
                    <DiffView trigger={linked.trigger} />
                  </div>
                ) : (
                  <p className="text-body text-ink-2">{more.noTrigger}</p>
                )}
              </TabsContent>
            </Tabs>

            <div className="sticky bottom-0 border-t border-rule-soft bg-paper px-6 py-4">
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
