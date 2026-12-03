"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { SkeletonRows } from "@/components/states/Skeletons";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Initials, Kbd } from "@/components/competitors/meta";
import { SchemaMismatchError } from "@/lib/api/errors";
import { useApproveDraft, useOutreach, useProspects, useRejectDraft } from "@/lib/api/queries";
import type { Draft } from "@/lib/api/types";
import { copy } from "@/lib/copy";
import { CheckSummary } from "./CheckTick";
import { ChannelIcon, DraftCard, viewStatus, type ViewStatus } from "./DraftCard";

const c = copy.outreach;
const UNDO_MS = 5000;
type Filter = "all" | ViewStatus;
type Pending = { kind: "approve" | "reject"; at: number; committed: boolean };

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
}

const STATUS_PILL: Record<ViewStatus, string> = {
  pending: "border-rule-soft bg-paper text-ink-2",
  approved: "border-good/20 bg-[#dcfce7] text-good",
  rejected: "border-bad/20 bg-[#fee2e2] text-[#b91c1c]",
};

function UndoToast({ label, at, onUndo }: { label: string; at: number; onUndo: () => void }) {
  const bar = useRef<HTMLSpanElement>(null);
  const [now, setNow] = useState(at);
  useEffect(() => {
    const left = Math.max(0, UNDO_MS - (Date.now() - at));
    bar.current?.animate?.([{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], { duration: left, fill: "forwards" });
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(t);
  }, [at]);
  const seconds = Math.max(0, Math.ceil((UNDO_MS - (now - at)) / 1000));
  return (
    <div
      role="status"
      className="fixed right-6 bottom-6 z-50 flex w-[420px] max-w-[calc(100vw-3rem)] flex-col overflow-hidden rounded-card border border-ink bg-ink text-paper"
    >
      <div className="flex items-center gap-4 px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-small font-semibold">{label}</p>
          <p className="num font-mono text-label text-paper/70">{c.sendsIn(seconds)}</p>
        </div>
        <button
          type="button"
          onClick={onUndo}
          className="inline-flex h-9 items-center gap-1.5 rounded-box border border-paper/30 px-3 text-small font-medium hover:bg-paper/10"
        >
          <RotateCcw aria-hidden className="size-4" />
          {c.undo}
        </button>
      </div>
      <span ref={bar} aria-hidden className="h-0.5 origin-left bg-paper/70" />
    </div>
  );
}

export function OutreachScreen({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const prospects = useProspects(id);
  const outreach = useOutreach(id);
  const approve = useApproveDraft(id);
  const reject = useRejectDraft(id);
  const [filter, setFilter] = useState<Filter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pending, setPending] = useState<Record<string, Pending>>({});
  const pendingRef = useRef(pending);
  const timers = useRef(new Map<string, number>());
  const commitRef = useRef<(draftId: string) => void>(() => {});

  const drafts = outreach.data ?? [];
  const statusOf = (d: Draft): ViewStatus => {
    const p = pending[d.id];
    return p ? (p.kind === "approve" ? "approved" : "rejected") : viewStatus(d.status);
  };
  const visible = drafts.filter((d) => filter === "all" || statusOf(d) === filter);
  const selected = drafts.find((d) => d.id === selectedId) ?? visible[0] ?? drafts[0];
  const prospectOf = (pid: string) => prospects.data?.find((p) => p.id === pid);

  useEffect(() => {
    pendingRef.current = pending;
  });

  useEffect(() => {
    commitRef.current = (draftId: string) => {
      timers.current.delete(draftId);
      const p = pendingRef.current[draftId];
      if (!p || p.committed) return;
      setPending((s) => ({ ...s, [draftId]: { ...p, committed: true } }));
      const m = p.kind === "approve" ? approve : reject;
      m.mutate(draftId, {
        onSettled: () =>
          setPending((s) => {
            const next = { ...s };
            delete next[draftId];
            return next;
          }),
      });
    };
  });

  // Leaving the screen commits any decision still inside its undo window.
  useEffect(() => {
    const map = timers.current;
    return () => {
      for (const [draftId, t] of map) {
        window.clearTimeout(t);
        commitRef.current(draftId);
      }
      map.clear();
    };
  }, []);

  function decide(draftId: string, kind: Pending["kind"]) {
    setPending((s) => ({ ...s, [draftId]: { kind, at: Date.now(), committed: false } }));
    pendingRef.current = { ...pendingRef.current, [draftId]: { kind, at: Date.now(), committed: false } };
    timers.current.set(
      draftId,
      window.setTimeout(() => commitRef.current(draftId), UNDO_MS),
    );
  }

  function undo(draftId: string) {
    const t = timers.current.get(draftId);
    if (t) window.clearTimeout(t);
    timers.current.delete(draftId);
    setPending((s) => {
      if (s[draftId]?.committed) return s;
      const next = { ...s };
      delete next[draftId];
      return next;
    });
  }

  const listRef = useRef(visible);
  useEffect(() => {
    listRef.current = visible;
  });
  const selectedKey = selected?.id;
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key !== "j" && e.key !== "k") return;
      const list = listRef.current;
      if (list.length === 0) return;
      e.preventDefault();
      const idx = list.findIndex((d) => d.id === selectedKey);
      const next = list[Math.min(list.length - 1, Math.max(0, idx + (e.key === "j" ? 1 : -1)))];
      setSelectedId(next.id);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedKey]);

  const error = outreach.error ?? prospects.error;
  const mismatch = error instanceof SchemaMismatchError;
  const count = (s: ViewStatus) => drafts.filter((d) => statusOf(d) === s).length;
  const filters: [Filter, string, number][] = [
    ["all", c.filters.all, drafts.length],
    ["pending", c.filters.pending, count("pending")],
    ["approved", c.filters.approved, count("approved")],
    ["rejected", c.filters.rejected, count("rejected")],
  ];
  const toasts = Object.entries(pending).filter(([, p]) => !p.committed);
  const lastToast = toasts.sort((a, b) => b[1].at - a[1].at)[0];

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
        <h1 className="text-title font-semibold tracking-tight" title={c.intro}>
          {c.title}
        </h1>
        {drafts.length > 0 && (
          <dl className="flex divide-x divide-rule-soft rounded-card border border-rule-soft bg-paper">
            {(["pending", "approved", "rejected"] as const).map((s) => (
              <div key={s} className="flex items-baseline gap-2.5 px-4 py-1.5">
                <dt className="label">{c.counts[s]}</dt>
                <dd
                  className={cn(
                    "num font-mono text-lead font-semibold",
                    s === "approved" && "text-good",
                    s === "rejected" && "text-[#b91c1c]",
                  )}
                >
                  {count(s)}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </header>

      {outreach.isPending ? (
        <SkeletonRows rows={3} />
      ) : error ? (
        <ErrorState
          title={mismatch ? copy.states.schemaMismatch.title : copy.states.error.title}
          message={mismatch ? copy.states.schemaMismatch.body : copy.states.error.body}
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
        <div className="grid min-h-[560px] grid-cols-1 overflow-hidden rounded-card border border-rule-soft bg-paper lg:grid-cols-[minmax(300px,400px)_1fr]">
          <aside className="flex min-h-0 flex-col border-b border-rule-soft lg:border-r lg:border-b-0">
            <div className="flex items-center justify-between gap-3 border-b border-rule-soft px-3 py-2">
              <h2 className="flex items-center gap-2 text-small font-semibold">
                {c.queueTitle}
                <span className="num rounded-full border border-rule-soft px-2 font-mono text-label font-normal text-ink-3">
                  {drafts.length}
                </span>
              </h2>
              <span className="flex items-center gap-1 text-label text-ink-3">
                <Kbd>J</Kbd>
                <Kbd>K</Kbd>
                <span className="ml-0.5">{c.moveHint}</span>
              </span>
            </div>
            <div role="group" aria-label={c.queueTitle} className="flex gap-1 border-b border-rule-soft bg-paper-3 p-2">
              {filters.map(([key, label, n]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={filter === key}
                  onClick={() => setFilter(key)}
                  className={cn(
                    "inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-[6px] text-label font-medium transition-colors",
                    filter === key ? "bg-paper text-ink ring-1 ring-rule-soft" : "text-ink-2 hover:text-ink",
                  )}
                >
                  {label}
                  <span className="num font-mono text-ink-3">{n}</span>
                </button>
              ))}
            </div>
            <ul className="flex-1 overflow-y-auto">
              {visible.length === 0 && <li className="px-4 py-6 text-small text-ink-3">{c.noneInFilter}</li>}
              {visible.map((d) => {
                const on = d.id === selected?.id;
                const s = statusOf(d);
                const company = prospectOf(d.prospect_id)?.company ?? c.unknownCompany;
                return (
                  <li key={d.id}>
                    <button
                      type="button"
                      aria-current={on ? "true" : undefined}
                      onClick={() => setSelectedId(d.id)}
                      className={cn(
                        "flex w-full flex-col gap-1 border-b border-l-2 border-b-rule-soft px-3 py-2 text-left transition-colors",
                        on ? "border-l-accent bg-accent-soft/70" : "border-l-transparent hover:bg-paper-3",
                      )}
                    >
                      <span className="flex items-center gap-2.5">
                        <Initials name={company} size="sm" />
                        <span className="min-w-0 flex-1 truncate text-small font-semibold">{company}</span>
                        <span className={cn("rounded-full border px-2 py-0.5 text-[0.6875rem] font-medium", STATUS_PILL[s])}>
                          {c.counts[s]}
                        </span>
                      </span>
                      <span className="truncate text-small text-ink-2">{d.subject}</span>
                      <span className="flex items-center justify-between gap-3">
                        <span className="inline-flex items-center gap-1.5 font-mono text-label text-ink-3">
                          <ChannelIcon channel={d.channel} className="size-3.5" />
                          {c.channels[d.channel]}
                        </span>
                        <CheckSummary checks={d.checks} />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </aside>
          <section className="min-w-0 bg-paper">
            {selected && (
              <DraftCard
                key={selected.id}
                campaignId={id}
                draft={selected}
                company={prospectOf(selected.prospect_id)?.company}
                domain={prospectOf(selected.prospect_id)?.domain}
                status={statusOf(selected)}
                undoable={!!pending[selected.id] && !pending[selected.id].committed}
                busy={!!pending[selected.id]}
                failed={approve.isError || reject.isError}
                onApprove={() => decide(selected.id, "approve")}
                onReject={() => decide(selected.id, "reject")}
                onUndo={() => undo(selected.id)}
              />
            )}
          </section>
        </div>
      )}

      <div>
        <Button asChild variant="secondary" size="lg">
          <Link href="/wallet">{c.openWallet}</Link>
        </Button>
      </div>

      {lastToast && (
        <UndoToast
          key={lastToast[0]}
          at={lastToast[1].at}
          label={(lastToast[1].kind === "approve" ? c.approvedToast : c.rejectedToast)(
            prospectOf(drafts.find((d) => d.id === lastToast[0])?.prospect_id ?? "")?.company ?? c.unknownCompany,
          )}
          onUndo={() => undo(lastToast[0])}
        />
      )}
    </div>
  );
}
