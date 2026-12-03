"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, LayoutGroup, MotionConfig, motion } from "motion/react";
import { RotateCcw } from "lucide-react";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { SkeletonRows } from "@/components/states/Skeletons";
import { Logo } from "@/components/campaign/Logo";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Kbd } from "@/components/competitors/meta";
import { SchemaMismatchError } from "@/lib/api/errors";
import { useApproveDraft, useCompetitors, useOutreach, useProspects, useRejectDraft } from "@/lib/api/queries";
import type { Draft } from "@/lib/api/types";
import { copy } from "@/lib/copy";
import { CHECK_KEYS, CheckDots } from "./CheckTick";
import { ChannelIcon, DraftCard, viewStatus, type ViewStatus } from "./DraftCard";

const c = copy.outreach;
const UNDO_MS = 5000;
const EASE = [0.16, 1, 0.3, 1] as const;
type Filter = "all" | ViewStatus;
/** Decision time, read only from event handlers. */
const stamp = () => Date.now();
type Pending = { kind: "approve" | "reject"; at: number; committed: boolean };

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
}

const STATUS_PILL: Record<ViewStatus, string> = {
  pending: "border-line bg-panel-2 text-ink-2",
  approved: "border-accent/30 bg-accent-soft text-accent",
  rejected: "border-danger/30 bg-danger-soft text-danger",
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
    <motion.div
      role="status"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: EASE }}
      className="fixed right-6 bottom-6 z-50 flex w-[420px] max-w-[calc(100vw-3rem)] flex-col overflow-hidden rounded-box border border-line bg-panel-2 text-ink"
    >
      <div className="flex items-center gap-4 px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-small font-semibold">{label}</p>
          <p className="num font-mono text-label text-ink-3">{c.sendsIn(seconds)}</p>
        </div>
        <button
          type="button"
          onClick={onUndo}
          className="inline-flex h-9 items-center gap-1.5 rounded-box border border-line-strong px-3 text-small font-medium hover:border-accent/50"
        >
          <RotateCcw aria-hidden className="size-4" />
          {c.undo}
          <span aria-hidden className="kbd ml-1">
            U
          </span>
        </button>
      </div>
      <span ref={bar} aria-hidden className="h-0.5 origin-left bg-accent" />
    </motion.div>
  );
}

/** One bar for the whole queue: approved, rejected and pending as segments, counts beside it. */
function ReviewStrip({ counts, total, allPass }: { counts: Record<ViewStatus, number>; total: number; allPass: number }) {
  const seg: [ViewStatus, string][] = [
    ["approved", "bg-accent"],
    ["rejected", "bg-danger"],
    ["pending", "bg-line-strong"],
  ];
  return (
    <section aria-label={c.reviewTitle} className="glass flex flex-wrap items-center gap-x-8 gap-y-3 px-5 py-3.5">
      <dl className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <div className="flex items-baseline gap-2">
          <dt className="text-label text-ink-3">{c.reviewed}</dt>
          <dd className="num font-mono text-lead font-semibold text-ink">
            {counts.approved + counts.rejected}
            <span className="text-small font-normal text-ink-3"> / {total}</span>
          </dd>
        </div>
        {(["pending", "approved", "rejected"] as const).map((s) => (
          <div key={s} className="flex items-baseline gap-2">
            <dt className="text-label text-ink-3">{c.counts[s]}</dt>
            <dd
              className={cn(
                "num font-mono text-lead font-semibold",
                s === "approved" ? "text-accent" : s === "rejected" ? "text-danger" : "text-ink",
              )}
            >
              <motion.span key={counts[s]} initial={{ opacity: 0.4 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}>
                {counts[s]}
              </motion.span>
            </dd>
          </div>
        ))}
        <div className="flex items-baseline gap-2">
          <dt className="text-label text-ink-3">{c.readyToApprove}</dt>
          <dd className="num font-mono text-lead font-semibold text-ink">
            {allPass}
            <span className="text-small font-normal text-ink-3"> / {total}</span>
          </dd>
        </div>
      </dl>
      <div aria-hidden className="flex h-2 min-w-48 flex-1 gap-0.5 overflow-hidden rounded-box">
        {seg.map(([s, bg]) =>
          counts[s] > 0 ? (
            <motion.span
              key={s}
              layout
              className={cn("h-full", bg)}
              initial={false}
              animate={{ flexGrow: counts[s] }}
              transition={{ type: "spring", stiffness: 420, damping: 34 }}
              style={{ flexBasis: 0 }}
            />
          ) : null,
        )}
      </div>
    </section>
  );
}

export function OutreachScreen({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const prospects = useProspects(id);
  const competitors = useCompetitors(id);
  const outreach = useOutreach(id);
  const approve = useApproveDraft(id);
  const reject = useRejectDraft(id);
  const [filter, setFilter] = useState<Filter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pending, setPending] = useState<Record<string, Pending>>({});
  const [dirty, setDirty] = useState(false);
  const pendingRef = useRef(pending);
  const timers = useRef(new Map<string, number>());
  const commitRef = useRef<(draftId: string) => void>(() => {});

  const drafts = outreach.data ?? [];
  const statusOf = (d: Draft): ViewStatus => {
    const p = pending[d.id];
    return p ? (p.kind === "approve" ? "approved" : "rejected") : viewStatus(d.status);
  };
  const prospectOf = (pid: string) => prospects.data?.find((p) => p.id === pid);
  // The prospect names the competitor by name or by domain; match either.
  const competitorOf = (used: string) => {
    const u = used.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "");
    return competitors.data?.find((x) => x.name.toLowerCase() === u || x.domain.toLowerCase().replace(/^www\./, "") === u);
  };

  // Group by the competitor each prospect uses, in order of first appearance, so the list reads top to bottom.
  const groups: { key: string; name: string; domain?: string; drafts: Draft[] }[] = [];
  for (const d of drafts) {
    if (filter !== "all" && statusOf(d) !== filter) continue;
    const used = prospectOf(d.prospect_id)?.competitor_used ?? c.unknownCompetitor;
    let g = groups.find((x) => x.key === used);
    if (!g) {
      const match = competitorOf(used);
      g = { key: used, name: match?.name ?? used, domain: match?.domain ?? (used.includes(".") ? used : undefined), drafts: [] };
      groups.push(g);
    }
    g.drafts.push(d);
  }
  const visible = groups.flatMap((g) => g.drafts);
  const selected = drafts.find((d) => d.id === selectedId) ?? visible[0] ?? drafts[0];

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
    const entry = { kind, at: stamp(), committed: false };
    setPending((s) => ({ ...s, [draftId]: entry }));
    pendingRef.current = { ...pendingRef.current, [draftId]: entry };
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

  // Keyboard: j and k move, a approves, r rejects, u undoes the last decision.
  // A keyboard decision moves on to the next pending draft, so a queue clears without the mouse.
  const keyState = useRef<{
    visible: Draft[];
    selected: Draft | undefined;
    dirty: boolean;
    statusOf: (d: Draft) => ViewStatus;
    decide: (draftId: string, kind: Pending["kind"]) => void;
    undo: (draftId: string) => void;
    pending: Record<string, Pending>;
  } | null>(null);
  useEffect(() => {
    keyState.current = { visible, selected, dirty, statusOf, decide, undo, pending };
  });
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = keyState.current;
      if (!k) return;
      const list = k.visible;
      const cur = k.selected;
      const key = e.key.toLowerCase();
      if (key === "j" || key === "k") {
        if (list.length === 0) return;
        e.preventDefault();
        const idx = list.findIndex((d) => d.id === cur?.id);
        setSelectedId(list[Math.min(list.length - 1, Math.max(0, idx + (key === "j" ? 1 : -1)))].id);
        return;
      }
      if (key === "u") {
        const last = Object.entries(k.pending)
          .filter(([, p]) => !p.committed)
          .sort((a, b) => b[1].at - a[1].at)[0];
        if (last) {
          e.preventDefault();
          k.undo(last[0]);
        }
        return;
      }
      if ((key === "a" || key === "r") && cur && k.statusOf(cur) === "pending" && !k.pending[cur.id]) {
        const blocked = CHECK_KEYS.some((ck) => !cur.checks[ck]);
        if (key === "a" && (blocked || k.dirty)) return;
        e.preventDefault();
        k.decide(cur.id, key === "a" ? "approve" : "reject");
        const idx = list.findIndex((d) => d.id === cur.id);
        const next = [...list.slice(idx + 1), ...list.slice(0, idx)].find((d) => k.statusOf(d) === "pending" && !k.pending[d.id]);
        if (next) setSelectedId(next.id);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const error = outreach.error ?? prospects.error;
  const mismatch = error instanceof SchemaMismatchError;
  const count = (s: ViewStatus) => drafts.filter((d) => statusOf(d) === s).length;
  const counts = { pending: count("pending"), approved: count("approved"), rejected: count("rejected") };
  const allPass = drafts.filter((d) => CHECK_KEYS.every((k) => d.checks[k])).length;
  const filters: [Filter, string, number][] = [
    ["all", c.filters.all, drafts.length],
    ["pending", c.filters.pending, counts.pending],
    ["approved", c.filters.approved, counts.approved],
    ["rejected", c.filters.rejected, counts.rejected],
  ];
  const toasts = Object.entries(pending).filter(([, p]) => !p.committed);
  const lastToast = toasts.sort((a, b) => b[1].at - a[1].at)[0];

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex flex-col gap-4">
        <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
          <div className="flex flex-col gap-1">
            <h1 className="text-title font-semibold tracking-tight">{c.title}</h1>
            <p className="text-small text-ink-3">{c.intro}</p>
          </div>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-label text-ink-3" aria-label={c.keysLabel}>
            {(
              [
                [["J", "K"], c.moveHint],
                [["A"], c.approve],
                [["R"], c.reject],
                [["U"], c.undo],
              ] as const
            ).map(([keys, label]) => (
              <span key={label} className="inline-flex items-center gap-1">
                {keys.map((k) => (
                  <Kbd key={k}>{k}</Kbd>
                ))}
                <span className="ml-0.5">{label}</span>
              </span>
            ))}
          </p>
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
          <>
            <ReviewStrip counts={counts} total={drafts.length} allPass={allPass} />
            <div className="grid min-h-[560px] grid-cols-1 overflow-hidden rounded-box border border-line bg-panel lg:grid-cols-[minmax(400px,500px)_1fr]">
              <aside className="flex min-h-0 flex-col border-b border-line lg:border-r lg:border-b-0">
                <div role="group" aria-label={c.queueTitle} className="flex gap-1 border-b border-line p-2">
                  <LayoutGroup id="outreach-filter">
                    {filters.map(([key, label, n]) => (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={filter === key}
                        onClick={() => setFilter(key)}
                        className={cn(
                          "relative inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-box text-label font-medium transition-colors",
                          filter === key ? "text-ink" : "text-ink-3 hover:text-ink",
                        )}
                      >
                        {filter === key && (
                          <motion.span
                            layoutId="outreach-filter-pill"
                            aria-hidden
                            className="absolute inset-0 rounded-box border border-line-strong bg-panel-2"
                            transition={{ type: "spring", stiffness: 420, damping: 34 }}
                          />
                        )}
                        <span className="relative">{label}</span>
                        <span className="num relative font-mono text-ink-3">{n}</span>
                      </button>
                    ))}
                  </LayoutGroup>
                </div>
                <div className="max-h-[680px] flex-1 overflow-y-auto">
                  {visible.length === 0 && <p className="px-4 py-6 text-small text-ink-3">{c.noneInFilter}</p>}
                  <LayoutGroup id="outreach-queue">
                    {groups.map((g) => {
                      const open = g.drafts.filter((d) => statusOf(d) === "pending").length;
                      return (
                        <section key={g.key} aria-label={g.name}>
                          <h2 className="sticky top-0 z-10 flex h-10 items-center gap-2.5 border-b border-line bg-panel-2 px-3">
                            <Logo name={g.name} domain={g.domain} size="sm" />
                            <span className="truncate text-small font-semibold text-ink">{g.name}</span>
                            <span className="ml-auto num font-mono text-label text-ink-3">{c.openOf(open, g.drafts.length)}</span>
                          </h2>
                          <ul>
                            <AnimatePresence initial={false}>
                              {g.drafts.map((d, i) => {
                                const on = d.id === selected?.id;
                                const s = statusOf(d);
                                const p = prospectOf(d.prospect_id);
                                const company = p?.company ?? c.unknownCompany;
                                return (
                                  <motion.li
                                    key={d.id}
                                    layout
                                    initial={{ opacity: 0, y: 6 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, x: -8, transition: { duration: 0.16 } }}
                                    transition={{ duration: 0.2, ease: EASE, delay: Math.min(i, 10) * 0.03 }}
                                  >
                                    <button
                                      type="button"
                                      aria-current={on ? "true" : undefined}
                                      onClick={() => setSelectedId(d.id)}
                                      className={cn(
                                        "group grid h-11 w-full grid-cols-[1.5rem_minmax(0,8.5rem)_minmax(0,1fr)_auto_4.75rem] items-center gap-2.5 border-b border-l-2 border-b-line px-3 text-left transition-colors duration-100",
                                        on ? "border-l-accent bg-accent-soft" : "border-l-transparent hover:bg-panel-2",
                                      )}
                                    >
                                      <Logo name={company} domain={p?.domain} size="sm" />
                                      <span className="flex min-w-0 items-center gap-1.5">
                                        <span className="truncate text-small font-semibold">{company}</span>
                                        <ChannelIcon channel={d.channel} className="size-3.5 shrink-0 text-ink-3" />
                                      </span>
                                      <span className="truncate text-small text-ink-2" title={d.subject}>
                                        {d.subject}
                                      </span>
                                      <CheckDots checks={d.checks} />
                                      <motion.span
                                        key={s}
                                        initial={{ opacity: 0, scale: 0.92 }}
                                        animate={{ opacity: 1, scale: 1 }}
                                        transition={{ duration: 0.12 }}
                                        className={cn("justify-self-end rounded-box border px-2 py-0.5 text-[0.6875rem] font-medium", STATUS_PILL[s])}
                                      >
                                        {c.counts[s]}
                                      </motion.span>
                                    </button>
                                  </motion.li>
                                );
                              })}
                            </AnimatePresence>
                          </ul>
                        </section>
                      );
                    })}
                  </LayoutGroup>
                </div>
              </aside>
              <section className="min-w-0 bg-panel">
                {selected && (
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.div
                      key={selected.id}
                      className="h-full"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.15 }}
                    >
                      <DraftCard
                        campaignId={id}
                        draft={selected}
                        company={prospectOf(selected.prospect_id)?.company}
                        domain={prospectOf(selected.prospect_id)?.domain}
                        competitor={(() => {
                          const used = prospectOf(selected.prospect_id)?.competitor_used;
                          return used ? (competitorOf(used)?.name ?? used) : undefined;
                        })()}
                        status={statusOf(selected)}
                        undoable={!!pending[selected.id] && !pending[selected.id].committed}
                        busy={!!pending[selected.id]}
                        failed={approve.isError || reject.isError}
                        onApprove={() => decide(selected.id, "approve")}
                        onReject={() => decide(selected.id, "reject")}
                        onUndo={() => undo(selected.id)}
                        onDirtyChange={setDirty}
                      />
                    </motion.div>
                  </AnimatePresence>
                )}
              </section>
            </div>
          </>
        )}

        <div>
          <Button asChild variant="secondary" size="lg">
            <Link href="/wallet">{c.openWallet}</Link>
          </Button>
        </div>

        <AnimatePresence>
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
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
