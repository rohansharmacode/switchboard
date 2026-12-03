"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CirclePlay, Globe, Loader2, SlidersHorizontal, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/components/ui/cn";
import { SectionHeader } from "@/components/ui/section-header";
import { Tip } from "@/components/ui/tooltip";
import { ErrorState } from "@/components/states/ErrorState";
import { useCreateCampaign, useEstimate, usePricing } from "@/lib/api/queries";
import { PaymentRequiredError, SchemaMismatchError } from "@/lib/api/errors";
import type { CreateCampaignInput, Preset } from "@/lib/api/types";
import { copy } from "@/lib/copy";
import { PRESET_ORDER, PRESET_URLS, REPLAY_ID } from "./presets";

const DEBOUNCE_MS = 400;

function isUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

function InfoTip({ content }: { content: string }) {
  return (
    <Tip content={content} side="left">
      <span className="grid size-5 place-items-center rounded-full border border-rule-soft font-mono text-micro text-ink-3">?</span>
    </Tip>
  );
}

/** Price list from GET /pricing: one row per billable step. */
function PriceList() {
  const pricing = usePricing();
  if (pricing.isPending) {
    return (
      <div className="flex flex-col gap-2" aria-busy="true">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-5 w-full" />
        ))}
      </div>
    );
  }
  if (pricing.isError || pricing.data.length === 0) {
    return <p className="text-small text-ink-3">{copy.start.priceListEmpty}</p>;
  }
  return (
    <ul className="flex flex-col">
      {pricing.data.map((item) => (
        <li key={item.action} className="flex h-9 items-center gap-3 border-t border-rule-faint first:border-t-0">
          <span className="min-w-0 flex-1 truncate text-small text-ink-2">{item.label ?? item.action}</span>
          <span aria-hidden className="h-px w-6 bg-rule-soft" />
          <span className="num w-12 text-right font-mono text-small font-medium text-ink">{item.credits}</span>
        </li>
      ))}
    </ul>
  );
}

export function StartForm() {
  const router = useRouter();
  // The console's preset picker links here with ?preset=, which prefills the form.
  const initial = useSearchParams().get("preset");
  const startPreset = PRESET_ORDER.find((p) => p === initial);
  const [url, setUrl] = useState(startPreset ? PRESET_URLS[startPreset] : "");
  const [preset, setPreset] = useState<Preset | undefined>(startPreset);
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
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      {/* URL bar with the start action inside it */}
      <div className="flex flex-col gap-3">
        <label htmlFor="product-url" className="mono-label text-ink-2">
          {copy.start.urlLabel}
        </label>
        <div
          className={cn(
            "flex items-center gap-2 rounded-card border bg-paper p-2 pl-4 transition-[border-color,box-shadow] duration-150",
            "focus-within:border-accent focus-within:shadow-[0_0_0_4px_var(--accent-soft)]",
            showInvalid ? "border-bad" : "border-rule",
          )}
        >
          <Globe aria-hidden className="size-5 shrink-0 text-ink-3" />
          <input
            id="product-url"
            type="url"
            inputMode="url"
            autoFocus
            autoComplete="off"
            spellCheck={false}
            value={url}
            placeholder={copy.start.urlPlaceholder}
            aria-invalid={showInvalid || undefined}
            onChange={(e) => {
              setUrl(e.target.value);
              setPreset(undefined);
            }}
            className="h-14 min-w-0 flex-1 bg-transparent font-mono text-lead text-ink outline-none placeholder:text-ink-3 focus-visible:outline-none"
          />
          <Button type="submit" size="lg" variant="primary" disabled={!input || create.isPending} className="group">
            {create.isPending ? <Loader2 aria-hidden className="animate-spin" /> : null}
            {create.isPending ? copy.start.starting : copy.start.startButton}
            {!create.isPending && (
              <ArrowRight aria-hidden className="transition-transform duration-150 group-hover:translate-x-0.5" />
            )}
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-small text-ink-3">{copy.start.presetsLabel}</span>
          {PRESET_ORDER.map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={preset === p}
              onClick={() => pickPreset(p)}
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-box border px-3 text-small font-medium transition-colors",
                preset === p
                  ? "border-accent-line bg-accent-soft text-accent"
                  : "border-rule-soft bg-paper text-ink-2 hover:border-rule hover:text-ink",
              )}
            >
              <Zap aria-hidden className="size-3.5" />
              {copy.start.presets[p]}
            </button>
          ))}
          <span className="ml-auto hidden items-center gap-1.5 text-label text-ink-3 sm:flex">
            <Kbd>↵</Kbd> {copy.start.submitHint}
          </span>
        </div>
        <p className="min-h-5 text-small text-bad">{showInvalid ? copy.start.invalidUrl : ""}</p>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        {/* Estimate plus the price list it is built from */}
        <section className="glass flex flex-col" aria-labelledby="estimate-title">
          <div className="px-5 pt-4">
            <SectionHeader id="estimate-title" label={copy.start.estimateTitle} aside={<InfoTip content={copy.start.estimateTooltip} />} />
          </div>
          <div className="flex min-h-[112px] flex-col justify-center gap-2 px-5 py-4" aria-live="polite">
            {!input ? (
              <>
                <p className="text-body font-medium text-ink">{copy.start.estimateEmptyTitle}</p>
                <p className="text-small text-ink-3">{copy.start.estimateEmptyBody}</p>
              </>
            ) : !settled || estimate.isPending ? (
              <div className="flex flex-col gap-2" aria-busy="true" aria-label="Loading">
                <Skeleton className="h-8 w-72" />
                <Skeleton className="h-4 w-56" />
              </div>
            ) : estimate.isError ? (
              <ErrorState
                title={copy.states.error.title}
                message={estimate.error instanceof SchemaMismatchError ? copy.states.schemaMismatch.body : copy.start.estimateError}
                onRetry={() => void estimate.refetch()}
                retrying={estimate.isFetching}
              />
            ) : (
              <>
                <p className="num text-title font-semibold text-ink">
                  {copy.start.estimate(estimate.data.credits_min, estimate.data.credits_max)}
                </p>
                {estimate.data.basis && (
                  <p className="text-small text-ink-3">
                    <span className="mono-label mr-2">{copy.start.estimateBasis}</span>
                    {estimate.data.basis}
                  </p>
                )}
              </>
            )}
          </div>
          <div className="border-t border-rule-soft bg-paper-3/70 px-5 pt-3 pb-4">
            <SectionHeader as="h3" label={copy.start.priceListTitle} aside={<InfoTip content={copy.start.priceListTooltip} />} />
            <div className="pt-2">
              <PriceList />
            </div>
          </div>
        </section>

        {/* Options and the replay shortcut */}
        <div className="flex flex-col gap-6">
          <section className="glass flex flex-col gap-4 p-5" aria-labelledby="options-title">
            <h2 id="options-title" className="flex items-center gap-2 text-body font-semibold">
              <SlidersHorizontal aria-hidden className="size-4 text-ink-3" />
              {copy.start.advancedLabel}
            </h2>
            <label className="flex flex-col gap-2 text-small font-medium text-ink-2">
              {copy.start.regionLabel}
              <Input value={region} placeholder={copy.start.regionPlaceholder} onChange={(e) => setRegion(e.target.value)} />
            </label>
            <label className="flex flex-col gap-2 text-small font-medium text-ink-2">
              {copy.start.idealCustomerLabel}
              <Input value={icp} placeholder={copy.start.idealCustomerPlaceholder} onChange={(e) => setIcp(e.target.value)} />
            </label>
          </section>
          <Link
            href={`/c/${REPLAY_ID}`}
            className="group flex items-center gap-3 rounded-card border border-rule-soft bg-paper px-5 py-4 text-small font-medium text-ink-2 transition-colors hover:border-rule hover:text-ink"
          >
            <CirclePlay aria-hidden className="size-5 text-accent" />
            <span className="flex-1">{copy.start.replayLink}</span>
            <ArrowRight aria-hidden className="size-4 text-ink-3 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>

      {startFailed && (
        <ErrorState
          title={copy.states.error.title}
          message={copy.start.startError}
          onRetry={() => input && create.mutate(input)}
          retrying={create.isPending}
        />
      )}
    </form>
  );
}
