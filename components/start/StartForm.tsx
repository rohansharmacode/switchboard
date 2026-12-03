"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/components/ui/cn";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { useCreateCampaign, useEstimate } from "@/lib/api/queries";
import { PaymentRequiredError, SchemaMismatchError } from "@/lib/api/errors";
import type { CreateCampaignInput, Preset } from "@/lib/api/types";
import { copy } from "@/lib/copy";

const DEBOUNCE_MS = 400;
const REPLAY_ID = "cmp_creem_replay";

const PRESET_URLS: Record<Preset, string> = {
  creem: "https://creem.io",
  keenable: "https://keenable.ai",
  verda: "https://verda.com",
};
const PRESET_ORDER: Preset[] = ["creem", "keenable", "verda"];

function isUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

export function StartForm() {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [preset, setPreset] = useState<Preset | undefined>();
  const [region, setRegion] = useState("");
  const [icp, setIcp] = useState("");
  const [touched, setTouched] = useState(false);

  const trimmed = url.trim();
  const valid = isUrl(trimmed);

  const input = useMemo<CreateCampaignInput | null>(() => {
    if (!valid) return null;
    return {
      product_url: trimmed,
      ...(preset ? { preset } : {}),
      ...(region.trim() ? { region: region.trim() } : {}),
      ...(icp.trim() ? { icp: icp.trim() } : {}),
    };
  }, [valid, trimmed, preset, region, icp]);

  const [debounced, setDebounced] = useState<CreateCampaignInput | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(input), DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [input]);

  const settled = debounced !== null && JSON.stringify(debounced) === JSON.stringify(input);
  const estimate = useEstimate(debounced);
  const create = useCreateCampaign({
    onSuccess: (campaign) => router.push(`/c/${campaign.id}`),
  });

  const pickPreset = (p: Preset) => {
    setPreset(p);
    setUrl(PRESET_URLS[p]);
    setTouched(false);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (input && !create.isPending) create.mutate(input);
  };

  const showInvalid = touched && trimmed !== "" && !valid;
  const startFailed = create.isError && !(create.error instanceof PaymentRequiredError);

  return (
    <form onSubmit={submit} className="flex flex-col gap-6" noValidate>
      <div className="flex flex-col gap-3">
        <label htmlFor="product-url" className="text-label uppercase tracking-wide text-ink-2">
          {copy.start.urlLabel}
        </label>
        <Input
          id="product-url"
          type="url"
          inputMode="url"
          autoFocus
          value={url}
          placeholder={copy.start.urlPlaceholder}
          aria-invalid={showInvalid || undefined}
          onChange={(e) => {
            setUrl(e.target.value);
            setPreset(undefined);
          }}
          className="h-20 px-6 text-title"
        />
        <p className="h-5 text-small text-bad">{showInvalid ? copy.start.invalidUrl : ""}</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <span className="text-small text-ink-2">{copy.start.presetsLabel}</span>
        {PRESET_ORDER.map((p) => (
          <Button
            key={p}
            type="button"
            variant="secondary"
            aria-pressed={preset === p}
            onClick={() => pickPreset(p)}
            className={cn(preset === p && "bg-ink text-paper")}
          >
            {copy.start.presets[p]}
          </Button>
        ))}
      </div>

      <details className="group border-y border-rule-soft py-3">
        <summary className="flex cursor-pointer list-none items-center gap-2 text-small text-ink-2">
          <ChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden />
          {copy.start.advancedLabel}
        </summary>
        <div className="grid grid-cols-2 gap-6 pt-4">
          <label className="flex flex-col gap-2 text-small text-ink-2">
            {copy.start.regionLabel}
            <Input
              value={region}
              placeholder={copy.start.regionPlaceholder}
              onChange={(e) => setRegion(e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-2 text-small text-ink-2">
            {copy.start.idealCustomerLabel}
            <Input
              value={icp}
              placeholder={copy.start.idealCustomerPlaceholder}
              onChange={(e) => setIcp(e.target.value)}
            />
          </label>
        </div>
      </details>

      <div className="flex flex-col gap-4">
        <div aria-live="polite">
          {!input ? (
            <EmptyState title={copy.start.estimateEmptyTitle} body={copy.start.estimateEmptyBody} />
          ) : !settled || estimate.isPending ? (
            <Skeleton className="h-8 w-72" aria-busy="true" aria-label="Loading" />
          ) : estimate.isError ? (
            <ErrorState
              title={copy.states.error.title}
              message={
                estimate.error instanceof SchemaMismatchError
                  ? copy.states.schemaMismatch.body
                  : copy.start.estimateError
              }
              onRetry={() => void estimate.refetch()}
              retrying={estimate.isFetching}
            />
          ) : (
            <p className="text-lead text-ink-2">
              {copy.start.estimate(estimate.data.credits_min, estimate.data.credits_max)}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-6">
          <Button type="submit" size="lg" variant="primary" disabled={!input || create.isPending}>
            {create.isPending ? copy.start.starting : copy.start.startButton}
          </Button>
          <Link
            href={`/c/${REPLAY_ID}`}
            className="text-small text-ink-2 underline underline-offset-4 hover:text-ink"
          >
            {copy.start.replayLink}
          </Link>
        </div>

        {startFailed && (
          <ErrorState
            title={copy.states.error.title}
            message={copy.start.startError}
            onRetry={() => input && create.mutate(input)}
            retrying={create.isPending}
          />
        )}
      </div>
    </form>
  );
}
