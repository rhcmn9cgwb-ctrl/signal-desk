"use client";

import type { SignalResult, SignalSide, WatchlistSortKey } from "@/lib/types";
import type { SortState } from "@/lib/watchlist";
import { cn } from "@/lib/format";
import { useI18n } from "@/lib/i18n/provider";
import { WatchlistTable } from "@/components/WatchlistTable";

export function WatchlistPanel({
  title,
  side,
  rows,
  selected,
  sort,
  onSort,
  onSelect,
  loading,
  total,
  avgScore,
}: {
  title: string;
  side: SignalSide;
  rows: SignalResult[];
  selected: string | null;
  sort: SortState;
  onSort: (key: WatchlistSortKey) => void;
  onSelect: (symbol: string) => void;
  loading: boolean;
  total: number;
  avgScore: number;
}) {
  const isBuy = side === "buy";
  const { pick } = useI18n();
  return (
    <section className="flex min-w-0 flex-col overflow-hidden rounded-md border border-hair bg-panel">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-hair px-3 py-2">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "flex h-5 w-5 items-center justify-center rounded text-[10px]",
              isBuy ? "bg-bull/15 text-bull" : "bg-bear/15 text-bear",
            )}
          >
            {isBuy ? "▲" : "▼"}
          </span>
          <h2 className="text-sm font-semibold text-ink">{title}</h2>
          <span
            className={cn(
              "num rounded px-1.5 py-0.5 text-2xs font-semibold",
              isBuy ? "bg-bull/10 text-bull" : "bg-bear/10 text-bear",
            )}
          >
            {rows.length}
          </span>
        </div>
        <div className="ml-auto flex items-center gap-3 text-2xs text-faint">
          <span className="hidden sm:inline">
            {total} {pick("im Universum · Ø Score", "in universe · avg score")}{" "}
            <span className="num text-muted">{avgScore.toFixed(0)}</span>
          </span>
          <span className="hidden lg:inline">
            {pick("Zeile anklicken für das volle Setup", "Click a row for the full setup")}
          </span>
        </div>
      </div>
      <WatchlistTable
        rows={rows}
        side={side}
        selected={selected}
        sort={sort}
        onSort={onSort}
        onSelect={onSelect}
        loading={loading}
      />
      <div className="mt-auto flex items-center justify-between gap-3 border-t border-hair px-3 py-1.5 text-2xs text-faint">
        <span>{pick("Regelbasierter Scan · Mindestscore 54", "Rule-based scan · minimum score 54")}</span>
        <span className="hidden sm:inline">
          {pick("Auto-Aktualisierung · Zeile anklicken", "Auto-refresh · click a row for setup")}
        </span>
      </div>
    </section>
  );
}
