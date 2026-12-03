"use client";

import { Moon, Sun } from "lucide-react";
import { Tip } from "@/components/ui/tooltip";
import { copy } from "@/lib/copy";
import { setTheme, useTheme } from "./theme";

/** Header button that flips between the dark and light themes. */
export function ThemeToggle() {
  const theme = useTheme();
  const next = theme === "dark" ? "light" : "dark";
  const label = next === "light" ? copy.theme.toLight : copy.theme.toDark;
  return (
    <Tip content={label} side="bottom" focusable={false}>
      <button
        type="button"
        onClick={() => setTheme(next)}
        aria-label={label}
        data-testid="theme-toggle"
        className="grid size-10 place-items-center rounded-box border border-rule-soft bg-paper text-ink-2 transition-colors hover:border-rule hover:text-ink"
      >
        {theme === "dark" ? <Sun aria-hidden className="size-4" /> : <Moon aria-hidden className="size-4" />}
      </button>
    </Tip>
  );
}
