import * as React from "react";
import { cn } from "@/components/ui/cn";

/** Dense data table: muted head, faint row rules, row hover. Numbers line up via tabular figures on body. */
function Table({ className, ...props }: React.ComponentProps<"table">) {
  return (
    <div className="glass w-full overflow-x-auto">
      <table data-slot="table" className={cn("w-full border-collapse text-small", className)} {...props} />
    </div>
  );
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return <thead className={cn("border-b border-rule-soft bg-paper-3", className)} {...props} />;
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return <tbody className={cn("[&_tr:last-child]:border-0", className)} {...props} />;
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      className={cn(
        "border-b border-rule-faint transition-colors hover:bg-paper-3 data-[state=selected]:bg-accent-soft",
        className,
      )}
      {...props}
    />
  );
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      className={cn("h-10 px-4 text-left align-middle text-label font-medium whitespace-nowrap text-ink-3", className)}
      {...props}
    />
  );
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return <td className={cn("px-4 py-3 align-middle text-ink", className)} {...props} />;
}

export { Table, TableHeader, TableBody, TableRow, TableHead, TableCell };
