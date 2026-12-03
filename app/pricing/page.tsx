import { PanelGrid } from "@/components/console/Widget";
import { PriceListWidget } from "@/components/console/widgets";
import { copy } from "@/lib/copy";

export default function PricingPage() {
  return (
    <div className="flex max-w-[720px] flex-col gap-5">
      <h1 className="text-title font-semibold">{copy.shell.nav.priceList}</h1>
      <PanelGrid>
        <PriceListWidget full />
      </PanelGrid>
    </div>
  );
}
