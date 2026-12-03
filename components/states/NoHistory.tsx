export function NoHistory({ domain }: { domain?: string }) {
  return (
    <div className="glass-inner flex flex-col gap-1 border border-dashed border-rule px-6 py-8">
      <p className="text-lead font-bold">No history saved for this page</p>
      <p className="max-w-[60ch] text-body text-ink-2">
        Keenable has no earlier copy of {domain ? <span className="font-mono">{domain}</span> : "this pricing page"}, so
        there is nothing to compare yet.
      </p>
    </div>
  );
}
