"use client";

import { useState } from "react";
import { Mail, MessageSquare, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/components/ui/cn";
import { Initials } from "@/components/competitors/meta";
import { copy } from "@/lib/copy";
import { usePatchDraft } from "@/lib/api/queries";
import type { Draft } from "@/lib/api/types";
import { CHECK_KEYS, ComplianceChecklist } from "./CheckTick";

export type ViewStatus = "pending" | "approved" | "rejected";

export function viewStatus(s: Draft["status"]): ViewStatus {
  return s === "queued" ? "approved" : s;
}

export const ChannelIcon = ({ channel, className }: { channel: Draft["channel"]; className?: string }) =>
  channel === "email" ? <Mail aria-hidden className={className} /> : <MessageSquare aria-hidden className={className} />;

type Props = {
  campaignId: string;
  draft: Draft;
  company: string | undefined;
  domain: string | undefined;
  status: ViewStatus;
  /** True while the 5 second undo window is open. */
  undoable: boolean;
  busy: boolean;
  failed: boolean;
  onApprove: () => void;
  onReject: () => void;
  onUndo: () => void;
};

/** The selected draft: editable subject and message, checks, and the approve or reject decision. */
export function DraftCard({ campaignId, draft, company, domain, status, undoable, busy, failed, onApprove, onReject, onUndo }: Props) {
  const c = copy.outreach;
  const [subject, setSubject] = useState(draft.subject);
  const [body, setBody] = useState(draft.body);
  const patch = usePatchDraft(campaignId);
  const failedChecks = CHECK_KEYS.filter((k) => !draft.checks[k]);
  const blocked = failedChecks.length > 0;
  const pending = status === "pending";
  const dirty = subject !== draft.subject || body !== draft.body;

  return (
    <article className="flex h-full flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b border-rule-soft px-6 py-4">
        <Initials name={company ?? c.unknownCompany} />
        <div className="min-w-0">
          <h2 className="truncate text-lead leading-tight font-semibold">{company ?? c.unknownCompany}</h2>
          {domain && <p className="truncate font-mono text-label text-ink-3">{domain}</p>}
        </div>
        <span className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-rule-soft px-2.5 py-1 text-label font-medium text-ink-2">
          <ChannelIcon channel={draft.channel} className="size-3.5" />
          {c.channels[draft.channel]}
        </span>
      </header>

      <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-5">
        {status !== "pending" && (
          <div
            role="status"
            className={cn(
              "flex flex-wrap items-center gap-3 rounded-card border px-4 py-3",
              status === "approved" ? "border-good/25 bg-good-bg" : "border-rule-soft bg-paper-3",
            )}
          >
            <p className={cn("text-body font-medium", status === "approved" ? "text-good" : "text-ink-2")}>
              {status === "approved" ? c.queued : c.rejectedNote}
            </p>
            {undoable && (
              <Button variant="secondary" size="sm" className="ml-auto" onClick={onUndo}>
                <RotateCcw />
                {c.undo}
              </Button>
            )}
          </div>
        )}

        <label className="flex flex-col gap-1.5">
          <span className="label">{c.subjectLabel}</span>
          <Input value={subject} disabled={!pending} onChange={(e) => setSubject(e.target.value)} className="font-medium" />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="label">{c.bodyLabel}</span>
          <textarea
            value={body}
            disabled={!pending}
            onChange={(e) => setBody(e.target.value)}
            rows={9}
            className="w-full resize-y rounded-input border border-rule-soft bg-paper p-4 text-body leading-relaxed text-ink outline-none focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/20 disabled:bg-paper-3 disabled:text-ink-2"
          />
        </label>
        {dirty && pending && (
          <div className="flex flex-wrap items-center gap-3 rounded-card border border-accent/25 bg-accent-soft px-4 py-2.5">
            <span className="text-small text-accent">{c.dirtyHint}</span>
            <div className="ml-auto flex gap-2">
              <Button
                variant="ghost"
                size="sm"
                disabled={patch.isPending}
                onClick={() => {
                  setSubject(draft.subject);
                  setBody(draft.body);
                }}
              >
                {c.discard}
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={patch.isPending}
                onClick={() => patch.mutate({ draftId: draft.id, patch: { subject, body } })}
              >
                {patch.isPending ? c.saving : c.saveChanges}
              </Button>
            </div>
          </div>
        )}
        {patch.isError && (
          <p role="alert" className="text-small text-bad">
            {copy.states.error.body}
          </p>
        )}

        <section className="flex flex-col gap-2">
          <h3 className="label">{c.checks.title}</h3>
          <ComplianceChecklist checks={draft.checks} />
        </section>
      </div>

      {pending && (
        <footer className="flex flex-wrap items-center gap-3 border-t border-rule-soft bg-paper-3 px-6 py-4">
          <Button variant="primary" disabled={blocked || dirty || busy} onClick={onApprove}>
            {c.approve}
          </Button>
          <Button variant="danger" disabled={busy} onClick={onReject}>
            {c.reject}
          </Button>
          {blocked ? (
            <p className="text-small text-[#b91c1c]">{c.blockedReason(failedChecks.map((k) => c.tickLabels[k]).join(", "))}</p>
          ) : (
            <p className="text-small text-ink-3">{dirty ? c.dirtyHint : c.editHint}</p>
          )}
        </footer>
      )}
      {failed && (
        <p role="alert" className="border-t border-rule-soft px-6 py-3 text-small text-bad">
          {copy.states.error.body}
        </p>
      )}
    </article>
  );
}
