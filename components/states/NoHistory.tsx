import { History } from "lucide-react";
import { EmptyState } from "@/components/states/EmptyState";
import { copy } from "@/lib/copy";

export function NoHistory({ domain }: { domain?: string }) {
  return <EmptyState icon={History} title={copy.states.noHistory.title} body={copy.states.noHistory.body(domain)} />;
}
