"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { PaymentHost } from "@/components/wallet/PaymentHost";
import { ApiResponseError, PaymentRequiredError, SchemaMismatchError } from "@/lib/api/errors";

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
  return (
    <QueryClientProvider client={client}>
      {children}
      <PaymentHost />
    </QueryClientProvider>
  );
}
