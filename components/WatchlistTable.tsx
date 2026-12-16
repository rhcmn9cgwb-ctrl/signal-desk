"use client";

import type { SignalResult, SignalSide, WatchlistSortKey } from "@/lib/types";
import type { SortState } from "@/lib/watchlist";
import { cn, fmtPct, fmtPrice } from "@/lib/format";
import { useI18n } from "@/lib/i18n/provider";
import { ScoreBar } from "@/components/ScoreBar";
import { SetupBadge } from "@/components/SetupBadge";
import { ChevronIcon } from "@/components/icons";

const COLUMNS: {
  key: WatchlistSortKey;
  label: string;
  labelDe: string;
  align: "left" | "right";
  className?: string;
  title: string;
  titleDe: string;
}[] = [
  { key: "symbol", label: "Symbol", labelDe: "Symbol", align: "left", title: "Ticker / company", titleDe: "Ticker / Unternehmen" },
  { key: "price", label: "Last", labelDe: "Kurs", align: "right", title: "Latest price", titleDe: "Letzter Kurs" },
  { key: "changePct", label: "Chg %", labelDe: "Änd. %", align: "right", title: "Change versus previous close", titleDe: "Änderung zum Vortagesschluss" },
  { key: "score", label: "Signal", labelDe: "Signal", align: "left", title: "Composite signal score (0-100)", titleDe: "Gesamtscore des Signals (0–100)" },
  { key: "riskReward", label: "R:R", labelDe: "C:R", align: "right", className: "hidden lg:table-cell", title: "Reward / risk to TP1", titleDe: "Chance / Risiko bis Ziel 1" },
  { key: "rsi", label: "RSI", labelDe: "RSI", align: "right", className: "hidden md:table-cell", title: "Relative Strength Index (14)", titleDe: "Relative-Stärke-Index (14)" },
  { key: "rvol", label: "RVOL", labelDe: "RVOL", align: "right", className: "hidden xl:table-cell", title: "Relative volume versus 20-bar average", titleDe: "Relatives Volumen zum 20-Bar-Durchschnitt" },
  { key: "sector", label: "Sector", labelDe: "Sektor", align: "left", className: "hidden 2xl:table-cell", title: "Sector", titleDe: "Sektor" },
];

const COLUMN_COUNT = COLUMNS.length + 1;

export function WatchlistTable({
  rows,
  side,
  selected,
  sort,
  onSort,
  onSelect,
  loading,
}: {
  rows: SignalResult[];
  side: SignalSide;
  selected: string | null;
  sort: SortState;
  onSort: (key: WatchlistSortKey) => void;
  onSelect: (symbol: string) => void;
  loading: boolean;
}) {
  const { pick } = useI18n();
  return (
    <div className="scroll-shadow max-h-[calc(100vh-260px)] min-h-[160px] overflow-auto">
      <table className="w-full border-collapse text-left">
        <thead className="sticky top-0 z-10 bg-panel">
          <tr className="border-b border-hair">
            {COLUMNS.slice(0, 4).map((column) => {
              const active = sort.key === column.key;
              return (
                <th
                  key={column.key}
                  scope="col"
                  className={cn(
                    "whitespace-nowrap px-2 py-1.5 text-2xs font-medium uppercase tracking-wide",
                    column.align === "right" ? "text-right" : "text-left",
                    column.className,
                  )}
                >
                  <button
                    onClick={() => onSort(column.key)}
                    title={`${pick("Sortieren nach", "Sort by")} ${pick(column.titleDe, column.title)}`}
                    className={cn(
                      "inline-flex items-center gap-0.5 transition-colors hover:text-ink",
                      active ? "text-ink" : "text-faint",
                    )}
                  >
                    {pick(column.labelDe, column.label)}
                    {active && <ChevronIcon up={sort.direction === "asc"} width={11} height={11} />}
                  </button>
                </th>
              );
            })}
            <th
              scope="col"
              className="hidden w-[132px] px-2 py-1.5 text-left text-2xs font-medium uppercase tracking-wide text-faint md:table-cell"
            >
              {pick("Setup", "Setup")}
            </th>
            {COLUMNS.slice(4).map((column) => {
              const active = sort.key === column.key;
              return (
                <th
                  key={column.key}
                  scope="col"
                  className={cn(
                    "whitespace-nowrap px-2 py-1.5 text-2xs font-medium uppercase tracking-wide",
                    column.align === "right" ? "text-right" : "text-left",
                    column.className,
                  )}
                >
                  <button
                    onClick={() => onSort(column.key)}
                    title={`${pick("Sortieren nach", "Sort by")} ${pick(column.titleDe, column.title)}`}
                    className={cn(
                      "inline-flex items-center gap-0.5 transition-colors hover:text-ink",
                      active ? "text-ink" : "text-faint",
                    )}
                  >
                    {pick(column.labelDe, column.label)}
                    {active && <ChevronIcon up={sort.direction === "asc"} width={11} height={11} />}
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {loading && rows.length === 0 &&
            Array.from({ length: 6 }).map((_, index) => (
              <tr key={`skeleton-${index}`} className="border-b border-hairSoft">
                <td colSpan={COLUMN_COUNT} className="px-2 py-3">
                  <div className="h-3 w-full animate-pulse rounded bg-elevated" />
                </td>
              </tr>
            ))}

          {!loading && rows.length === 0 && (
            <tr>
              <td colSpan={COLUMN_COUNT} className="px-3 py-10 text-center">
                <p className="text-sm text-muted">
                  {pick("Keine Kandidaten für diesen Filter.", "No candidates match the current filter.")}
                </p>
                <p className="mt-1 text-2xs text-faint">
                  {pick(
                    "Anderen Zeitrahmen wählen oder die Suche leeren.",
                    "Try another timeframe or clear the search field.",
                  )}
                </p>
              </td>
            </tr>
          )}

          {rows.map((row) => {
            const isSelected = selected === row.symbol;
            const rsi = row.indicators.rsi14;
            return (
              <tr
                key={row.symbol}
                onClick={() => onSelect(row.symbol)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelect(row.symbol);
                  }
                }}
                tabIndex={0}
                aria-selected={isSelected}
                className={cn(
                  "group cursor-pointer border-b border-hairSoft transition-colors",
                  isSelected ? "bg-accent/10" : "hover:bg-elevated/60",
                )}
              >
                <td className="max-w-[190px] px-2 py-1.5">
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        "h-6 w-[2px] shrink-0 rounded",
                        isSelected ? "bg-accent" : "bg-transparent",
                      )}
                      aria-hidden
                    />
                    <div className="min-w-0">
                      <div className="num text-xs font-semibold tracking-wide text-ink">
                        {row.symbol}
                      </div>
                      <div className="truncate text-2xs text-faint">{row.name}</div>
                      <div className="mt-0.5 md:hidden">
                        <SetupBadge label={row.setupLabel} side={side} />
                      </div>
                    </div>
                  </div>
                </td>

                <td className="whitespace-nowrap px-2 py-1.5 text-right">
                  <div className="num text-xs text-ink">{fmtPrice(row.quote.price)}</div>
                </td>

                <td
                  className={cn(
                    "num whitespace-nowrap px-2 py-1.5 text-right text-xs",
                    row.quote.changePct >= 0 ? "text-bull" : "text-bear",
                  )}
                >
                  {fmtPct(row.quote.changePct)}
                </td>

                <td className="px-2 py-1.5">
                  <ScoreBar score={row.score} />
                </td>

                <td className="hidden max-w-[132px] px-2 py-1.5 md:table-cell">
                  <SetupBadge label={row.setupLabel} side={side} />
                </td>

                <td className="num hidden px-2 py-1.5 text-right text-xs text-ink lg:table-cell">
                  {row.tradeSetup.riskReward.toFixed(1)}
                </td>

                <td
                  className={cn(
                    "num hidden px-2 py-1.5 text-right text-xs md:table-cell",
                    rsi >= 70 ? "text-bear" : rsi <= 30 ? "text-bull" : "text-muted",
                  )}
                  title={`RSI ${rsi.toFixed(1)}`}
                >
                  {rsi.toFixed(0)}
                </td>

                <td
                  className={cn(
                    "num hidden px-2 py-1.5 text-right text-xs xl:table-cell",
                    row.indicators.rvol >= 1.5 ? "text-ink" : "text-muted",
                  )}
                >
                  {row.indicators.rvol.toFixed(2)}×
                </td>

                <td className="hidden max-w-[130px] truncate px-2 py-1.5 text-2xs text-muted 2xl:table-cell">
                  {row.sector}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
