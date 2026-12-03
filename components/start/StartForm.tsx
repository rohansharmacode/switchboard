"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Check, Cpu, CreditCard, Globe, Loader2, Search, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/components/ui/cn";
import { Tip } from "@/components/ui/tooltip";
import { useTickUp } from "@/components/ui/use-tick-up";
import "@/components/ui/motion.css";
import { ErrorState } from "@/components/states/ErrorState";
import { useCreateCampaign, useEstimate, usePricing, useWallet } from "@/lib/api/queries";
import { PaymentRequiredError, SchemaMismatchError } from "@/lib/api/errors";
import type { CreateCampaignInput, Estimate, Preset } from "@/lib/api/types";
import { copy } from "@/lib/copy";
import { PRESET_ORDER, PRESET_URLS } from "./presets";

const DEBOUNCE_MS = 400;

const PRESET_ICON: Record<Preset, LucideIcon> = { creem: CreditCard, keenable: Search, verda: Cpu };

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
      <span className="grid size-5 place-items-center rounded-box border border-line font-mono text-micro text-ink-3">?</span>
    </Tip>
  );
}

function PanelHead({ id, title, aside }: { id?: string; title: string; aside?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 id={id} className="text-small font-semibold text-ink">
        {title}
      </h2>
      {aside}
    </div>
  );
}

/** One preset as a card: name, category and what the run looks for. */
function PresetCard({ preset, selected, onPick }: { preset: Preset; selected: boolean; onPick: () => void }) {
  const Icon = PRESET_ICON[preset];
  const info = copy.start.presetCards[preset];
  const descId = `preset-${preset}-desc`;
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={copy.start.presets[preset]}
      aria-describedby={descId}
      onClick={onPick}
      className={cn(
        "group relative flex flex-col gap-3 rounded-box border p-4 text-left",
        "transition-[border-color,background-color,box-shadow,translate] duration-[120ms] ease-[cubic-bezier(.16,1,.3,1)]",
        "hover:-translate-y-px active:translate-y-0 motion-reduce:hover:translate-y-0",
        "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-accent/45",
        selected
          ? "border-accent bg-accent-soft shadow-[0_0_0_1px_var(--accent)]"
          : "border-line bg-panel hover:border-accent/40 hover:shadow-[0_0_0_1px_color-mix(in_oklab,var(--accent)_12%,transparent)]",
      )}
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className={cn(
            "grid size-9 shrink-0 place-items-center rounded-box border",
            selected ? "border-accent/40 bg-panel text-accent" : "border-line bg-panel-2 text-ink-2",
          )}
        >
          <Icon className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-small font-semibold text-ink">{copy.start.presets[preset]}</p>
          <p className="text-label text-ink-3">{info.category}</p>
        </div>
        <span
          aria-hidden
          className={cn(
            "grid size-5 shrink-0 place-items-center rounded-box border transition-colors",
            selected ? "border-accent bg-accent text-accent-on" : "border-line-strong bg-panel text-transparent",
          )}
        >
          <Check className="size-3" strokeWidth={3} />
        </span>
      </div>
      <div id={descId} className="flex flex-col gap-1.5 border-t border-line pt-3">
        <span className="text-label text-ink-3">{copy.start.presetFindsLabel}</span>
        <ul className="flex flex-wrap gap-1.5">
          {info.finds.map((f) => (
            <li
              key={f}
              className={cn(
                "rounded-box border px-2 py-0.5 text-label",
                selected ? "border-accent/40 bg-panel text-ink" : "border-line bg-panel-2 text-ink-2",
              )}
            >
              {f}
            </li>
          ))}
        </ul>
      </div>
    </button>
  );
}

/** A returned number that ticks up over 700ms and flashes the accent when it changes. */
function TickNumber({ value }: { value: number }) {
  const shown = useTickUp(value, 0);
  return (
    <span key={value} className="sb-flash num font-mono text-title font-semibold tracking-tight">
      {shown}
    </span>
  );
}

/** Where the estimate sits against the wallet balance. Every number here comes from the API. */
function RangeMeter({ estimate, balance }: { estimate: Estimate; balance: number | undefined }) {
  const top = Math.max(estimate.credits_max, balance ?? 0, 1);
  const pct = (n: number) => `${Math.min(100, (n / top) * 100)}%`;
  const covers = balance !== undefined && balance >= estimate.credits_max;
  return (
    <div className="flex flex-col gap-2">
      <div aria-hidden className="relative h-2.5 rounded-box bg-panel-2">
        <div
          className="absolute inset-y-0 rounded-box bg-accent transition-[left,width] duration-300 ease-[cubic-bezier(.65,0,.35,1)]"
          style={{ left: pct(estimate.credits_min), width: `calc(${pct(estimate.credits_max)} - ${pct(estimate.credits_min)})` }}
        />
        {balance !== undefined && (
          <div
            className="absolute -top-1 -bottom-1 w-0.5 bg-ink transition-[left] duration-300 ease-[cubic-bezier(.65,0,.35,1)]"
            style={{ left: `calc(${pct(balance)} - 1px)` }}
          />
        )}
      </div>
      <dl className="grid grid-cols-3 gap-2 text-label">
        <div>
          <dt className="text-ink-3">{copy.start.rangeMin}</dt>
          <dd className="num font-mono font-medium text-ink">{estimate.credits_min}</dd>
        </div>
        <div className="text-center">
          <dt className="text-ink-3">{copy.start.rangeMax}</dt>
          <dd className="num font-mono font-medium text-ink">{estimate.credits_max}</dd>
        </div>
        <div className="text-right">
          <dt className="text-ink-3">{copy.start.balanceLabel}</dt>
          <dd className="num font-mono font-medium text-ink">{balance ?? copy.start.balancePending}</dd>
        </div>
      </dl>
      {balance !== undefined && (
        <p className={cn("flex items-center gap-2 text-label", covers ? "text-accent" : "text-warn")}>
          <span aria-hidden className={cn("size-1.5 rounded-box", covers ? "bg-accent" : "bg-warn")} />
          {covers ? copy.start.balanceCovers : copy.start.balanceShort}
        </p>
      )}
    </div>
  );
}

/** Price list from GET /pricing: one row per billable step. */
function PriceList() {
  const pricing = usePricing();
  if (pricing.isPending) {
    return (
      <div className="flex flex-col gap-3 py-1" aria-busy="true">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center justify-between">
            <Skeleton className={cn("h-3", ["w-32", "w-40", "w-28", "w-36"][i])} />
            <Skeleton className="h-3 w-8" />
          </div>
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
        <li key={item.action} className="flex h-9 items-center gap-3 border-t border-line first:border-t-0">
          <span className="min-w-0 flex-1 truncate text-small text-ink-2">{item.label ?? item.action}</span>
          <span className="num font-mono text-small font-medium text-ink">{item.credits}</span>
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
  const wallet = useWallet();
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
    <form onSubmit={submit} className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]" noValidate>
      {/* The campaign form */}
      <section className="glass flex flex-col" aria-label={copy.console.newTitle}>
        <div className="flex flex-col gap-2 p-5">
          <label htmlFor="product-url" className="text-small font-semibold text-ink">
            {copy.start.urlLabel}
          </label>
          <div className="relative">
            <Globe aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3" />
            <Input
              id="product-url"
              type="url"
              inputMode="url"
              autoFocus
              autoComplete="off"
              spellCheck={false}
              value={url}
              placeholder={copy.start.urlPlaceholder}
              aria-invalid={showInvalid || undefined}
              aria-describedby={showInvalid ? "product-url-error" : undefined}
              onChange={(e) => {
                setUrl(e.target.value);
                setPreset(undefined);
              }}
              className="h-11 pl-9 font-mono text-body"
            />
          </div>
          {showInvalid && (
            <p id="product-url-error" className="text-label text-danger">
              {copy.start.invalidUrl}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-3 border-t border-line p-5" role="group" aria-labelledby="presets-title">
          <PanelHead id="presets-title" title={copy.start.presetCardsTitle} />
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {PRESET_ORDER.map((p) => (
              <PresetCard key={p} preset={p} selected={preset === p} onPick={() => pickPreset(p)} />
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-line p-5" role="group" aria-labelledby="options-title">
          <PanelHead
            id="options-title"
            title={copy.start.advancedLabel}
            aside={<span className="text-label text-ink-3">{copy.start.optionsHint}</span>}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-label font-medium text-ink-2">
              {copy.start.regionLabel}
              <Input value={region} placeholder={copy.start.regionPlaceholder} onChange={(e) => setRegion(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1.5 text-label font-medium text-ink-2">
              {copy.start.idealCustomerLabel}
              <Input value={icp} placeholder={copy.start.idealCustomerPlaceholder} onChange={(e) => setIcp(e.target.value)} />
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 border-t border-line bg-panel-2 px-5 py-4">
          <Button type="submit" size="lg" variant="primary" disabled={!input || create.isPending} className="group">
            {create.isPending ? <Loader2 aria-hidden className="animate-spin" /> : null}
            {create.isPending ? copy.start.starting : copy.start.startButton}
            {!create.isPending && (
              <ArrowRight aria-hidden className="transition-transform duration-150 group-hover:translate-x-0.5" />
            )}
          </Button>
          <span className="hidden items-center gap-1.5 text-label text-ink-3 sm:flex">
            <Kbd>↵</Kbd> {copy.start.submitHint}
          </span>
        </div>
      </section>

      {/* Cost estimate from POST /estimate, and the price list it is built from */}
      <aside className="glass flex flex-col lg:sticky lg:top-[calc(var(--header-h)+1rem)]" aria-labelledby="estimate-title">
        <div className="flex flex-col gap-4 p-5" aria-live="polite">
          <PanelHead id="estimate-title" title={copy.start.estimateTitle} aside={<InfoTip content={copy.start.estimateTooltip} />} />
          {!input ? (
            <div className="flex flex-col gap-1 rounded-box border border-dashed border-line-strong bg-panel-2 px-4 py-6 text-center">
              <p className="text-small font-semibold text-ink">{copy.start.estimateEmptyTitle}</p>
              <p className="text-label text-ink-3">{copy.start.estimateEmptyBody}</p>
            </div>
          ) : !settled || estimate.isPending ? (
            <div className="flex flex-col gap-3" aria-busy="true" aria-label={copy.start.estimateLoading}>
              <Skeleton className="h-2.5 w-24" />
              <Skeleton className="h-9 w-48" />
              <Skeleton className="h-2.5 w-full rounded-box" />
              <Skeleton className="h-2.5 w-40" />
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
              <div className="flex flex-col gap-1">
                <span className="text-label text-ink-3">{copy.start.estimateRangeLabel}</span>
                <p className="num flex items-baseline gap-2 text-ink">
                  <span className="sr-only">{copy.start.estimatePrefix} </span>
                  <TickNumber value={estimate.data.credits_min} />
                  <span className="text-small text-ink-3"> {copy.start.estimateTo} </span>
                  <TickNumber value={estimate.data.credits_max} />
                  <span className="text-small text-ink-3"> {copy.start.estimateUnit}</span>
                </p>
              </div>
              <RangeMeter estimate={estimate.data} balance={wallet.data?.balance} />
              {estimate.data.basis && (
                <p className="rounded-box bg-panel-2 px-3 py-2 text-label text-ink-2">
                  <span className="mr-1.5 font-medium text-ink">{copy.start.estimateBasis}</span>
                  {estimate.data.basis}
                </p>
              )}
            </>
          )}
        </div>
        <div className="flex flex-col gap-2 border-t border-line p-5">
          <PanelHead title={copy.start.priceListTitle} aside={<InfoTip content={copy.start.priceListTooltip} />} />
          <PriceList />
        </div>
      </aside>

      {startFailed && (
        <div className="lg:col-span-2">
          <ErrorState
            title={copy.states.error.title}
            message={copy.start.startError}
            onRetry={() => input && create.mutate(input)}
            retrying={create.isPending}
          />
        </div>
      )}
    </form>
  );
}
