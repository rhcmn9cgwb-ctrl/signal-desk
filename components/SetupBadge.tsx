"use client";

import type { SignalSide } from "@/lib/types";
import { cn } from "@/lib/format";
import { useI18n } from "@/lib/i18n/provider";

export function SetupBadge({
  label,
  side,
  className,
}: {
  label: string;
  side: SignalSide;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full truncate rounded border px-1.5 py-0.5 text-2xs font-medium leading-none",
        side === "buy"
          ? "border-bull/25 bg-bull/10 text-bull"
          : "border-bear/25 bg-bear/10 text-bear",
        className,
      )}
      title={label}
    >
      {label}
    </span>
  );
}

export function SidePill({ side, short }: { side: SignalSide; short?: boolean }) {
  const { pick } = useI18n();
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded px-1.5 py-[3px] text-2xs font-semibold uppercase tracking-wide",
        side === "buy" ? "bg-bull/15 text-bull" : "bg-bear/15 text-bear",
      )}
    >
      <span className="text-[8px]">{side === "buy" ? "▲" : "▼"}</span>
      {short
        ? side === "buy"
          ? pick("Kauf", "Buy")
          : pick("Verkauf", "Sell")
        : side === "buy"
          ? pick("Kaufen / Aufstocken", "Buy / add")
          : pick("Verkaufen / Reduzieren", "Sell / trim")}
    </span>
  );
}
