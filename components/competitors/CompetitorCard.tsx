"use client";

import { useState } from "react";
import type { Competitor } from "@/lib/api/types";
import {
  Card,
  CardContent,
  CardHeader,
  CardLabel,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/states/EmptyState";
import { NoHistory } from "@/components/states/NoHistory";
import { copy } from "@/lib/copy";
import { BeforeAfter } from "./BeforeAfter";
import { TriggerTimeline } from "./TriggerTimeline";

export function CompetitorCard({ competitor }: { competitor: Competitor }) {
  const { name, domain, pricing_summary, triggers, history_available } =
    competitor;
  const [selectedId, setSelectedId] = useState<string | undefined>(
    triggers[0]?.id,
  );
  const selected = triggers.find((t) => t.id === selectedId) ?? triggers[0];

  return (
    <Card>
      <CardHeader>
        <div className="flex items-baseline gap-4">
          <CardTitle className="text-title">{name}</CardTitle>
          <span className="font-mono text-small text-ink-2">{domain}</span>
        </div>
        <CardLabel>
          {history_available
            ? `${triggers.length} ${triggers.length === 1 ? copy.competitors.trigger : copy.competitors.triggers}`
            : copy.competitors.noHistoryLabel}
        </CardLabel>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <p className="max-w-[72ch] text-body text-ink-2">{pricing_summary}</p>
        {!history_available ? (
          <NoHistory domain={domain} />
        ) : triggers.length === 0 ? (
          <EmptyState
            title={copy.competitors.noTriggersTitle}
            body={copy.competitors.noTriggersBody}
          />
        ) : (
          <>
            <TriggerTimeline
              triggers={triggers}
              selectedId={selected?.id}
              onSelect={setSelectedId}
            />
            {selected && <BeforeAfter trigger={selected} />}
          </>
        )}
      </CardContent>
    </Card>
  );
}
