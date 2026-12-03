"use client";

import { Suspense, use } from "react";
import Link from "next/link";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { SkeletonRows } from "@/components/states/Skeletons";
import { Button } from "@/components/ui/button";
import { DraftCard } from "@/components/outreach/DraftCard";
import { SchemaMismatchError } from "@/lib/api/errors";
import { useOutreach, useProspects } from "@/lib/api/queries";
import { copy } from "@/lib/copy";

export default function OutreachPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<SkeletonRows rows={3} />}>
      <OutreachScreen params={params} />
    </Suspense>
  );
}

function OutreachScreen({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const prospects = useProspects(id);
  const outreach = useOutreach(id);
  const c = copy.outreach;

  const drafts = outreach.data ?? [];
  const count = (...s: string[]) =>
    drafts.filter((d) => s.includes(d.status)).length;
  const companyOf = (pid: string) =>
    prospects.data?.find((p) => p.id === pid)?.company;

  const error = outreach.error ?? prospects.error;
  const mismatch = error instanceof SchemaMismatchError;
  const tiles: [string, number][] = [
    [c.counts.pending, count("pending")],
    [c.counts.approved, count("approved", "queued")],
    [c.counts.rejected, count("rejected")],
  ];

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-title font-semibold tracking-tight">{c.title}</h1>
        <p className="mt-2 max-w-[64ch] text-lead text-ink-2">{c.intro}</p>
      </div>

      {outreach.isPending ? (
        <SkeletonRows rows={3} />
      ) : error ? (
        <ErrorState
          title={
            mismatch
              ? copy.states.schemaMismatch.title
              : copy.states.error.title
          }
          message={
            mismatch ? copy.states.schemaMismatch.body : copy.states.error.body
          }
          onRetry={() => {
            void outreach.refetch();
            void prospects.refetch();
          }}
          retrying={outreach.isFetching}
        />
      ) : drafts.length === 0 ? (
        <EmptyState
          title={c.emptyTitle}
          body={c.emptyBody}
          action={
            <Button asChild variant="primary">
              <Link href="/">{c.emptyAction}</Link>
            </Button>
          }
        />
      ) : (
        <>
          <dl className="glass grid grid-cols-3 overflow-hidden">
            {tiles.map(([label, n]) => (
              <div
                key={label}
                className="border-r border-rule-soft p-5 last:border-r-0"
              >
                <dt className="text-small text-ink-2">{label}</dt>
                <dd className="text-stat font-semibold">{n}</dd>
              </div>
            ))}
          </dl>
          <div className="flex flex-col gap-6">
            {drafts.map((d) => (
              <DraftCard
                key={d.id}
                campaignId={id}
                draft={d}
                company={companyOf(d.prospect_id)}
              />
            ))}
          </div>
        </>
      )}

      <div>
        <Button asChild variant="primary" size="lg">
          <Link href="/wallet">{c.openWallet}</Link>
        </Button>
      </div>
    </div>
  );
}
