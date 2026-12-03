"use client";

import { useEffect, useRef, useState } from "react";

/** Tweens the shown number toward the target. Respects reduced motion. */
export function useTickUp(target: number, initial = target, duration = 700): number {
  const [shown, setShown] = useState(initial);
  // Always holds the number on screen, so a restarted effect tweens from there.
  const shownRef = useRef(initial);

  useEffect(() => {
    const from = shownRef.current;
    if (from === target) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = reduce ? 1 : Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = Math.round(from + (target - from) * eased);
      shownRef.current = next;
      setShown(next);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);

  return shown;
}
