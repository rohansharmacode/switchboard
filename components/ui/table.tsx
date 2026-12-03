import * as React from "react";
import { cn } from "@/components/ui/cn";

function Table({ className, ...props }: React.ComponentProps<"table">) {
  return (
    <div className="glass w-full overflow-x-auto">
      <table data-slot="table" className={cn("w-full border-collapse text-body", className)} {...props} />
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
      className={cn("border-b border-rule-soft data-[state=selected]:bg-paper-2 hover:bg-paper-3", className)}
      {...props}
    />
  );
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return <th className={cn("label px-5 py-3 text-left", className)} {...props} />;
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return <td className={cn("px-5 py-4 align-top", className)} {...props} />;
}

export { Table, TableHeader, TableBody, TableRow, TableHead, TableCell };
