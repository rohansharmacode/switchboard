"use client";

import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Dialog } from "radix-ui";
import { motion } from "motion/react";
import {
  Activity,
  CirclePlay,
  CirclePlus,
  CornerDownLeft,
  LayoutGrid,
  Loader2,
  ReceiptText,
  Search,
  Send,
  Target,
  Users,
  Wallet,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/components/ui/cn";
import { Kbd } from "@/components/ui/kbd";
import { PRESET_ORDER, PRESET_URLS, REPLAY_ID } from "@/components/start/presets";
import { PaymentRequiredError } from "@/lib/api/errors";
import { useCreateCampaign } from "@/lib/api/queries";
import { apiMode, demoMode } from "@/lib/api";
import type { Preset } from "@/lib/api/types";
import { copy } from "@/lib/copy";
import { LogoMark } from "./Logo";

const OPEN_EVENT = "sb:open-palette";

/** Opens the palette from any button. */
export function openPalette() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

type Command = {
  id: string;
  group: keyof typeof copy.palette.groups;
  label: string;
  icon: LucideIcon;
  hint?: string;
  run: () => void;
};

const n = copy.shell.nav;

export function CommandPalette() {
  const router = useRouter();
  const pathname = usePathname() ?? "/";
  const campaignId = /^\/c\/([^/]+)/.exec(pathname)?.[1];
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [pending, setPending] = useState<Preset | null>(null);

  const create = useCreateCampaign({
    onSuccess: (campaign) => {
      setPending(null);
      setOpen(false);
      router.push(`/c/${campaign.id}`);
    },
  });

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_EVENT, onOpen);
    };
  }, []);

  const commands = useMemo<Command[]>(() => {
    const go = (href: string) => () => {
      setOpen(false);
      router.push(href);
    };
    const list: Command[] = [
      { id: "home", group: "go", label: n.consoleHome, icon: LayoutGrid, run: go("/") },
      { id: "new", group: "go", label: n.newCampaign, icon: CirclePlus, run: go("/new") },
    ];
    if (campaignId) {
      const base = `/c/${campaignId}`;
      list.push(
        { id: "run", group: "go", label: n.run, icon: Activity, hint: campaignId, run: go(base) },
        { id: "competitors", group: "go", label: n.competitors, icon: Target, hint: campaignId, run: go(`${base}/competitors`) },
        { id: "prospects", group: "go", label: n.prospects, icon: Users, hint: campaignId, run: go(`${base}/prospects`) },
        { id: "outreach", group: "go", label: n.outreach, icon: Send, hint: campaignId, run: go(`${base}/outreach`) },
      );
    }
    list.push(
      { id: "wallet", group: "go", label: n.wallet, icon: Wallet, run: go("/wallet") },
      { id: "pricing", group: "go", label: n.priceList, icon: ReceiptText, run: go("/pricing") },
    );
    for (const p of PRESET_ORDER) {
      list.push({
        id: `preset-${p}`,
        group: "start",
        label: copy.palette.startPreset(copy.start.presets[p]),
        icon: Zap,
        hint: PRESET_URLS[p].replace(/^https?:\/\//, ""),
        run: () => {
          setPending(p);
          create.mutate({ product_url: PRESET_URLS[p], preset: p });
        },
      });
    }
    if (apiMode === "mock" && !demoMode) list.push({ id: "replay", group: "demo", label: copy.palette.openReplay, icon: CirclePlay, run: go(`/c/${REPLAY_ID}`) });
    return list;
  }, [campaignId, router, create]);

  const q = query.trim().toLowerCase();
  const visible = q ? commands.filter((c) => `${c.label} ${c.hint ?? ""}`.toLowerCase().includes(q)) : commands;
  const current = Math.min(active, Math.max(visible.length - 1, 0));

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((current + 1) % Math.max(visible.length, 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((current - 1 + visible.length) % Math.max(visible.length, 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      visible[current]?.run();
    }
  };

  const groups = (Object.keys(copy.palette.groups) as Command["group"][]).filter((g) => visible.some((c) => c.group === g));

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) {
          setQuery("");
          setActive(0);
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[80] bg-ink/15" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-[14vh] left-1/2 z-[81] w-[min(640px,calc(100vw-2rem))] -translate-x-1/2 outline-none"
        >
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: "spring", stiffness: 500, damping: 36 }}
            className="glass-solid overflow-hidden"
          >
            <Dialog.Title className="sr-only">{copy.palette.title}</Dialog.Title>
            <div className="flex h-14 items-center gap-3 border-b border-rule-soft px-4">
              <Search aria-hidden className="size-5 text-ink-3" />
              <input
                autoFocus
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActive(0);
                }}
                onKeyDown={onKeyDown}
                placeholder={copy.palette.placeholder}
                aria-label={copy.palette.placeholder}
                aria-controls="palette-list"
                aria-activedescendant={visible[current] ? `cmd-${visible[current].id}` : undefined}
                className="h-full flex-1 bg-transparent text-body text-ink outline-none placeholder:text-ink-3 focus-visible:outline-none"
              />
              <Kbd>esc</Kbd>
            </div>
            <ul id="palette-list" role="listbox" aria-label={copy.palette.title} className="max-h-[52vh] overflow-y-auto p-2">
              {visible.length === 0 && <li className="px-3 py-6 text-center text-small text-ink-3">{copy.palette.empty}</li>}
              {groups.map((g) => (
                <li key={g} role="presentation">
                  <p className="mono-label px-3 pt-3 pb-1.5">{copy.palette.groups[g]}</p>
                  <ul role="presentation">
                    {visible
                      .filter((c) => c.group === g)
                      .map((c) => {
                        const i = visible.indexOf(c);
                        const on = i === current;
                        const busy = pending !== null && c.id === `preset-${pending}` && create.isPending;
                        const Icon = busy ? Loader2 : c.icon;
                        return (
                          <li
                            key={c.id}
                            id={`cmd-${c.id}`}
                            role="option"
                            aria-selected={on}
                            onMouseMove={() => setActive(i)}
                            onClick={c.run}
                            className={cn(
                              "relative flex h-11 cursor-pointer items-center gap-3 rounded-box px-3 text-body",
                              on ? "bg-accent-soft text-ink" : "text-ink-2",
                            )}
                          >
                            {on && <span aria-hidden className="absolute top-2.5 bottom-2.5 left-0 w-0.5 rounded-full bg-accent" />}
                            <Icon aria-hidden className={cn("size-4", on ? "text-accent" : "text-ink-3", busy && "animate-spin")} />
                            <span className="flex-1 truncate">{busy ? copy.palette.starting : c.label}</span>
                            {c.hint && <span className="truncate font-mono text-micro text-ink-3">{c.hint}</span>}
                            {on && <CornerDownLeft aria-hidden className="size-4 text-ink-3" />}
                          </li>
                        );
                      })}
                  </ul>
                </li>
              ))}
            </ul>
            {create.isError && !(create.error instanceof PaymentRequiredError) && <p className="border-t border-rule-soft px-4 py-2 text-small text-bad">{copy.palette.startFailed}</p>}
            <div className="flex h-10 items-center gap-4 border-t border-rule-soft bg-paper-3 px-4 text-small text-ink-3">
              <LogoMark size={16} />
              <span className="ml-auto flex items-center gap-1.5">
                <Kbd>↑</Kbd>
                <Kbd>↓</Kbd> {copy.palette.move}
              </span>
              <span className="flex items-center gap-1.5">
                <Kbd>↵</Kbd> {copy.palette.open}
              </span>
              <span className="flex items-center gap-1.5">
                <Kbd>esc</Kbd> {copy.palette.close}
              </span>
            </div>
          </motion.div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
