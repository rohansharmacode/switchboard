"use client";

import { CircleAlert, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";

type ErrorStateProps = {
  title?: string;
  message: string;
  onRetry?: () => void;
  retrying?: boolean;
};

export function ErrorState({ title = "This did not load", message, onRetry, retrying = false }: ErrorStateProps) {
  return (
    <div role="alert" className="flex items-start gap-4 rounded-card border border-bad/25 bg-bad-bg px-5 py-4">
      <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-bad" />
      <div className="flex-1">
        <p className="text-body font-semibold text-bad">{title}</p>
        <p className="mt-1 max-w-[64ch] text-small text-ink-2">{message}</p>
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry} disabled={retrying}>
          <RotateCw className={retrying ? "animate-spin" : undefined} />
          {retrying ? "Retrying" : "Try again"}
        </Button>
      )}
    </div>
  );
}
