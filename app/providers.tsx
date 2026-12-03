"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { PaymentHost } from "@/components/wallet/PaymentHost";
import { ApiResponseError, PaymentRequiredError, SchemaMismatchError } from "@/lib/api/errors";
import { payment } from "@/lib/api/payment";
import { queryKeys } from "@/lib/api/queries";

// Retry only transient failures. 402 goes to the payment dialog, schema and 4xx errors are final.
function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof PaymentRequiredError || error instanceof SchemaMismatchError) return false;
  if (error instanceof ApiResponseError && error.status >= 400 && error.status < 500) return false;
  return failureCount < 2;
}

export function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: shouldRetry, staleTime: 10_000, refetchOnWindowFocus: false },
      mutations: { retry: false },
    },
  });
}

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(makeQueryClient);
  // After a top-up clears a 402, refresh the wallet everywhere it shows.
  useEffect(
    () => payment.onPaid(() => void client.invalidateQueries({ queryKey: queryKeys.wallet() })),
    [client],
  );
  return (
    <QueryClientProvider client={client}>
      {children}
      <PaymentHost />
    </QueryClientProvider>
  );
}
