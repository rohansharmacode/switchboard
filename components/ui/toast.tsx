"use client";

import { useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CircleCheck, Undo2, X } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { copy } from "@/lib/copy";

export type ToastTone = "refund" | "success";

export type Toast = { id: number; tone: ToastTone; title: string; body?: string; key?: string };

const TTL_MS = 5000;
const MAX = 3;

let toasts: Toast[] = [];
let nextId = 1;
const timers = new Map<number, ReturnType<typeof setTimeout>>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function dismissToast(id: number) {
  const timer = timers.get(id);
  if (timer) clearTimeout(timer);
  timers.delete(id);
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

function arm(id: number) {
  const old = timers.get(id);
  if (old) clearTimeout(old);
  timers.set(id, setTimeout(() => dismissToast(id), TTL_MS));
}

/** True while a toast with this key is on screen. */
export function hasToast(key: string): boolean {
  return toasts.some((t) => t.key === key);
}

/** Push a toast from anywhere on the client. */
export function toast(input: Omit<Toast, "id">): number {
  // A keyed toast replaces the one on screen with the same key and restarts its timer.
  const existing = input.key ? toasts.find((t) => t.key === input.key) : undefined;
  if (existing) {
    toasts = toasts.map((t) => (t.id === existing.id ? { ...input, id: existing.id } : t));
    arm(existing.id);
    emit();
    return existing.id;
  }
  const id = nextId++;
  toasts = [...toasts, { ...input, id }];
  for (const dropped of toasts.slice(0, Math.max(0, toasts.length - MAX))) timers.delete(dropped.id);
  toasts = toasts.slice(-MAX);
  arm(id);
  emit();
  return id;
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const snapshot = () => toasts;
const EMPTY: Toast[] = [];
const serverSnapshot = (): Toast[] => EMPTY;

const ICON = { refund: Undo2, success: CircleCheck } as const;

export function Toaster() {
  const items = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  return (
    <section
      aria-label={copy.toast.region}
      className="pointer-events-none fixed right-4 bottom-4 z-[70] flex w-[min(400px,calc(100vw-2rem))] flex-col gap-2"
    >
      <AnimatePresence initial={false}>
        {items.map((t) => {
          const Icon = ICON[t.tone];
          return (
            <motion.div
              key={t.id}
              layout
              role="status"
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 24 }}
              transition={{ type: "spring", stiffness: 420, damping: 34 }}
              className="pointer-events-auto flex items-start gap-3 rounded-card border border-line bg-panel p-4 shadow-[var(--shadow-pop)]"
            >
              <span
                aria-hidden
                className={cn(
                  "grid size-8 shrink-0 place-items-center rounded-box",
                  t.tone === "refund" ? "bg-accent-soft text-accent" : "bg-accent-soft text-accent",
                )}
              >
                <Icon className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-body font-semibold leading-snug text-ink">{t.title}</p>
                {t.body && <p className="mt-0.5 text-small text-ink-2">{t.body}</p>}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                aria-label={copy.toast.dismiss}
                className="grid size-7 place-items-center rounded-chip text-ink-3 hover:bg-panel-2 hover:text-ink"
              >
                <X className="size-4" aria-hidden />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </section>
  );
}
