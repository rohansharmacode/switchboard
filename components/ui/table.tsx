import * as React from "react";
import { cn } from "@/components/ui/cn";
import { tk } from "@/components/ui/tokens";

/** Dense data table on the one radius: sunken head, faint row rules, row hover. */
function Table({ className, ...props }: React.ComponentProps<"table">) {
  return (
    <div className={cn("w-full overflow-x-auto border", tk.radius, tk.panel, tk.line)}>
      <table data-slot="table" className={cn("w-full border-collapse text-small", className)} {...props} />
    </div>
  );
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return <thead className={cn("border-b", tk.line, tk.sunken, className)} {...props} />;
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return <tbody className={cn("[&_tr:last-child]:border-0", className)} {...props} />;
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      className={cn(
        "border-b transition-colors data-[state=selected]:bg-[var(--accent-soft)]",
        tk.line,
        tk.hover,
        className,
      )}
      {...props}
    />
  );
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      className={cn("h-10 px-4 text-left align-middle text-label font-medium whitespace-nowrap text-ink-2", className)}
      {...props}
    />
  );
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return <td className={cn("px-4 py-3 align-middle text-ink", className)} {...props} />;
}

export { Table, TableHeader, TableBody, TableRow, TableHead, TableCell };
