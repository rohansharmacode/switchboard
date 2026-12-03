"use client";

import { TriangleAlert, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { copy } from "@/lib/copy";

type ErrorStateProps = {
  title?: string;
  message: string;
  onRetry?: () => void;
  retrying?: boolean;
};

/** Failed request: icon, what failed, how to fix it, one retry action. */
export function ErrorState({ title = copy.states.error.loadFailed, message, onRetry, retrying = false }: ErrorStateProps) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-card border border-danger/30 bg-danger-soft px-4 py-3.5">
      <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-box border border-danger/30 bg-panel text-danger">
        <TriangleAlert className="size-4" />
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="text-small font-semibold text-ink">{title}</p>
        <p className="mt-0.5 max-w-[64ch] text-small text-ink-2">{message}</p>
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry} disabled={retrying} type="button">
          <RotateCw className={retrying ? "animate-spin" : undefined} />
          {retrying ? copy.states.error.retrying : copy.states.error.retry}
        </Button>
      )}
    </div>
  );
}
