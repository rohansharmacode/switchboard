"use client";

import { useRouter } from "next/navigation";
import { RotateCcw } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { useRerunCampaign } from "@/lib/api/queries";
import { copy } from "@/lib/copy";

/** Starts a new campaign with the same inputs and opens it. A 402 opens the top-up dialog and retries. */
export function RerunButton({ campaignId, variant = "secondary", className }: { campaignId: string; variant?: "primary" | "secondary"; className?: string }) {
  const router = useRouter();
  const rerun = useRerunCampaign({ onSuccess: (campaign) => router.push(`/c/${campaign.id}`) });
  const c = copy.campaign;
  return (
    <span className={cn("inline-flex flex-col items-start gap-1", className)}>
      <button
        type="button"
        title={c.rerunHint}
        disabled={rerun.isPending}
        onClick={() => rerun.mutate(campaignId)}
        className={cn(buttonVariants({ variant, size: "sm" }), "gap-2")}
      >
        <RotateCcw aria-hidden className={cn("size-3.5", rerun.isPending && "animate-spin")} />
        {rerun.isPending ? c.rerunning : c.rerun}
      </button>
      {rerun.isError && rerun.error?.name !== "PaymentRequiredError" && (
        <span role="alert" className="text-label text-bad">
          {c.rerunFailed}
        </span>
      )}
    </span>
  );
}
