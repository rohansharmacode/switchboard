"use client";

import { createContext, useContext } from "react";
import type { RunStreamState } from "@/lib/api/queries";

const RunStreamContext = createContext<RunStreamState | null>(null);

export const RunStreamProvider = RunStreamContext.Provider;

export function useSharedRunStream(): RunStreamState {
  const value = useContext(RunStreamContext);
  if (!value) throw new Error("useSharedRunStream must be used inside the campaign layout");
  return value;
}
