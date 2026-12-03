"use client";
import { useEffect, useRef } from "react";
import { animate } from "motion";

/** Plays a short fade and rise on the element each time key changes. Skips it for reduced motion. */
export function useEnter<T extends HTMLElement>(key: unknown) {
  const ref = useRef<T>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    animate(el, { opacity: [0, 1], y: [6, 0] }, { duration: 0.24, ease: [0.2, 0.8, 0.2, 1] });
  }, [key]);
  return ref;
}
