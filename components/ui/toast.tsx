"use client";

import { useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CircleCheck, Undo2, X } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { copy } from "@/lib/copy";

export type ToastTone = "refund" | "success";

export type Toast = { id: number; tone: ToastTone; title: string; body?: string };

const TTL_MS = 5000;
const MAX = 4;

let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function dismissToast(id: number) {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

/** Push a toast from anywhere on the client. */
export function toast(input: Omit<Toast, "id">): number {
  const id = nextId++;
  toasts = [...toasts, { ...input, id }].slice(-MAX);
  emit();
  setTimeout(() => dismissToast(id), TTL_MS);
  return id;
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const snapshot = () => toasts;
const serverSnapshot = (): Toast[] => [];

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
              className="pointer-events-auto flex items-start gap-3 rounded-card border border-rule-soft bg-paper p-4 shadow-pop"
            >
              <span
                aria-hidden
                className={cn(
                  "grid size-8 shrink-0 place-items-center rounded-box",
                  t.tone === "refund" ? "bg-good-bg text-good" : "bg-accent-soft text-accent",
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
                className="grid size-7 place-items-center rounded-chip text-ink-3 hover:bg-paper-2 hover:text-ink"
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
