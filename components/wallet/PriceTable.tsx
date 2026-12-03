import type { PriceItem } from "@/lib/api/types";
import { copy } from "@/lib/copy";
import { Panel } from "./Panel";

const p = copy.wallet.pricing;
const nf = new Intl.NumberFormat("en-US");

/** Dense price list: label, code, credits. */
export function PriceTable({ items, className }: { items: PriceItem[]; className?: string }) {
  return (
    <Panel
      id="price-table"
      title={p.tableTitle}
      hint={p.sub}
      aside={<span className="num font-mono text-label text-ink-3">{p.steps(items.length)}</span>}
      className={className}
    >
      <table className="w-full border-collapse text-small">
        <thead className="bg-paper-3">
          <tr className="border-b border-rule-soft">
            <th scope="col" className="mono-label px-4 py-2 text-left">{p.columns.action}</th>
            <th scope="col" className="mono-label px-3 py-2 text-left">{p.columns.code}</th>
            <th scope="col" className="mono-label px-4 py-2 text-right">{p.columns.credits}</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.action} className="border-b border-rule-faint last:border-b-0 hover:bg-paper-2">
              <td className="px-4 py-2 text-ink">{item.label ?? item.action}</td>
              <td className="px-3 py-2 font-mono text-micro text-ink-3">{item.action}</td>
              <td className="num px-4 py-2 text-right font-mono font-semibold text-ink">{nf.format(item.credits)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}
