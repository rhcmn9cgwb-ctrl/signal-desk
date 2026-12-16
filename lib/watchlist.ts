import type { SignalResult, WatchlistSortKey } from "@/lib/types";

export interface SortState {
  key: WatchlistSortKey;
  direction: "asc" | "desc";
}

export const DEFAULT_SORT: SortState = { key: "score", direction: "desc" };

export function sortSignals(rows: SignalResult[], sort: SortState): SignalResult[] {
  const factor = sort.direction === "asc" ? 1 : -1;
  return rows.slice().sort((a, b) => {
    switch (sort.key) {
      case "symbol":
        return a.symbol.localeCompare(b.symbol) * factor;
      case "sector":
        return (a.sector.localeCompare(b.sector) || a.symbol.localeCompare(b.symbol)) * factor;
      case "price":
        return (a.quote.price - b.quote.price) * factor;
      case "changePct":
        return (a.quote.changePct - b.quote.changePct) * factor;
      case "rsi":
        return (a.indicators.rsi14 - b.indicators.rsi14) * factor;
      case "rvol":
        return (a.indicators.rvol - b.indicators.rvol) * factor;
      case "riskReward":
        return (a.tradeSetup.riskReward - b.tradeSetup.riskReward) * factor;
      default:
        return (a.score - b.score) * factor;
    }
  });
}

export function filterSignals(rows: SignalResult[], query: string): SignalResult[] {
  const q = query.trim().toLowerCase();
  if (!q) return rows;
  return rows.filter(
    (row) =>
      row.symbol.toLowerCase().includes(q) ||
      row.name.toLowerCase().includes(q) ||
      row.sector.toLowerCase().includes(q) ||
      row.setupLabel.toLowerCase().includes(q),
  );
}
