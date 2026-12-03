// Typed errors thrown by lib/api/client.ts and lib/api/mock/handlers.ts.
import type { PaymentRequired } from "./types";

export class PaymentRequiredError extends Error {
  readonly payment: PaymentRequired;
  constructor(payment: PaymentRequired) {
    super("payment_required");
    this.name = "PaymentRequiredError";
    this.payment = payment;
  }
}

export class ApiResponseError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message?: string) {
    super(message ?? code);
    this.name = "ApiResponseError";
    this.status = status;
    this.code = code;
  }
}

// The response did not match the Zod schema. The page shows a small error state.
export class SchemaMismatchError extends Error {
  readonly endpoint: string;
  readonly issues: string[];
  constructor(endpoint: string, issues: string[]) {
    super(`Schema mismatch on ${endpoint}`);
    this.name = "SchemaMismatchError";
    this.endpoint = endpoint;
    this.issues = issues;
  }
}
