"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { copy } from "@/lib/copy";
import { useApproveDraft, usePatchDraft, useRejectDraft } from "@/lib/api/queries";
import type { Draft } from "@/lib/api/types";
import { CheckTick } from "./CheckTick";

type Props = { campaignId: string; draft: Draft; company: string | undefined };

export function DraftCard({ campaignId, draft, company }: Props) {
  const [editing, setEditing] = useState(false);
  const [subject, setSubject] = useState(draft.subject);
  const [body, setBody] = useState(draft.body);
  const approve = useApproveDraft(campaignId);
  const reject = useRejectDraft(campaignId);
  const patch = usePatchDraft(campaignId, { onSuccess: () => setEditing(false) });

  const c = copy.outreach;
  const failed = (Object.keys(draft.checks) as (keyof Draft["checks"])[]).filter((k) => !draft.checks[k]);
  const blocked = failed.length > 0;
  const pending = draft.status === "pending";
  const busy = approve.isPending || reject.isPending || patch.isPending;

  return (
    <article className="border border-rule p-6">
      <header className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-lead font-semibold">{company ?? c.unknownCompany}</h2>
        <span className="border border-rule-soft px-2 py-1 text-small text-ink-2">{c.channels[draft.channel]}</span>
      </header>

      {editing ? (
        <div className="mt-4 flex flex-col gap-3">
          <label className="flex flex-col gap-1 text-small text-ink-2">
            {c.subjectLabel}
            <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1 text-small text-ink-2">
            {c.bodyLabel}
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={8}
              className="w-full border border-rule bg-paper p-4 text-body text-ink focus-visible:border-accent"
            />
          </label>
          <div className="flex gap-3">
            <Button
              variant="primary"
              disabled={patch.isPending}
              onClick={() => patch.mutate({ draftId: draft.id, patch: { subject, body } })}
            >
              {patch.isPending ? c.saving : c.save}
            </Button>
            <Button
              variant="ghost"
              disabled={patch.isPending}
              onClick={() => {
                setSubject(draft.subject);
                setBody(draft.body);
                setEditing(false);
              }}
            >
              {c.cancel}
            </Button>
          </div>
          {patch.isError && (
            <p role="alert" className="text-small text-bad">
              {copy.states.error.body}
            </p>
          )}
        </div>
      ) : (
        <div className="mt-4">
          <p className="text-body font-semibold">{draft.subject}</p>
          <p className="mt-2 max-w-[70ch] whitespace-pre-wrap text-body text-ink-2">{draft.body}</p>
        </div>
      )}

      <ul className="mt-5 flex flex-wrap gap-3" aria-label={c.checks.title}>
        <CheckTick label={c.tickLabels.opt_out_link} ok={draft.checks.opt_out_link} />
        <CheckTick label={c.tickLabels.evidence_linked} ok={draft.checks.evidence_linked} />
        <CheckTick label={c.tickLabels.not_on_dnc_list} ok={draft.checks.not_on_dnc_list} />
      </ul>

      {pending && !editing && (
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button variant="primary" disabled={blocked || busy} onClick={() => approve.mutate(draft.id)}>
            {c.approve}
          </Button>
          <Button variant="secondary" disabled={busy} onClick={() => setEditing(true)}>
            {c.edit}
          </Button>
          <Button variant="danger" disabled={busy} onClick={() => reject.mutate(draft.id)}>
            {c.reject}
          </Button>
          {blocked && (
            <p className="text-small text-bad">{c.blockedReason(failed.map((k) => c.tickLabels[k]).join(", "))}</p>
          )}
        </div>
      )}
      {(approve.isError || reject.isError) && (
        <p role="alert" className="mt-3 text-small text-bad">
          {copy.states.error.body}
        </p>
      )}
      {(draft.status === "approved" || draft.status === "queued") && (
        <p className="mt-5 text-body font-medium text-good">{c.queued}</p>
      )}
      {draft.status === "rejected" && <p className="mt-5 text-body text-ink-2">{c.rejectedNote}</p>}
    </article>
  );
}
