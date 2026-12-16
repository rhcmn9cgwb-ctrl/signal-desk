"use client";

import type { MacroSnapshot } from "@/lib/types";
import { macroAdjustment } from "@/lib/macro";
import { cn } from "@/lib/format";
import { useI18n } from "@/lib/i18n/provider";

export function MacroStrip({ macro }: { macro: MacroSnapshot | null }) {
  const { pick, locale } = useI18n();

  if (!macro || !macro.available) {
    return (
      <div className="mb-2 rounded border border-hair bg-panel px-3 py-1.5 text-2xs text-faint">
        {pick(
          "Makro-Daten (10Y, Inflation, VIX) sind gerade nicht verfügbar.",
          "Macro data (10Y, inflation, VIX) is not available right now.",
        )}
      </div>
    );
  }

  const adj = macroAdjustment(macro.score);
  const tone =
    macro.regime === "risk-on" ? "text-bull" : macro.regime === "risk-off" ? "text-bear" : "text-muted";
  const regime =
    macro.regime === "risk-on"
      ? pick("Risiko-an", "Risk-on")
      : macro.regime === "risk-off"
        ? pick("Risiko-scheu", "Risk-off")
        : pick("Neutral", "Neutral");

  const inflationPeriod = (() => {
    const value = macro.inflationAsOf;
    if (!value) return "";
    const month = value.match(/^(\d{4})-(\d{2})$/);
    if (!month) return ` (${value})`;
    const label = new Intl.DateTimeFormat(locale === "de" ? "de-DE" : "en-US", {
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(Number(month[1]), Number(month[2]) - 1, 1)));
    return ` (${label})`;
  })();

  const signed = (value: number) => `${value > 0 ? "+" : ""}${value.toFixed(2)}`;
  const effect = (value: number) => `${value > 0 ? "+" : ""}${value}`;

  return (
    <div
      className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 rounded border border-hair bg-panel px-3 py-1.5 text-2xs text-faint"
      title={pick(
        `Stand ${macro.asOf ?? "–"} · Quellen: ${macro.source}. Der Makro-Score verschiebt jedes Signal um höchstens ±3 Punkte.`,
        `As of ${macro.asOf ?? "–"} · sources: ${macro.source}. The macro score moves each signal by at most ±3 points.`,
      )}
    >
      <span className="font-semibold uppercase tracking-wider text-muted">
        {pick("Makro", "Macro")}
      </span>
      <span>
        {pick("10-Jahres-Zins", "10-year yield")}{" "}
        <span className="num text-ink">
          {macro.yield10y === null ? "n/a" : `${macro.yield10y.toFixed(2)} %`}
        </span>
        {macro.yield10yChange1m !== null && (
          <span className={cn("num ml-1", macro.yield10yChange1m > 0 ? "text-bear" : "text-bull")}>
            {` (${signed(macro.yield10yChange1m)})`}
          </span>
        )}
      </span>
      <span>
        {pick("Inflation", "Inflation")}{" "}
        <span className="num text-ink">
          {macro.inflationYoY === null ? "n/a" : `${macro.inflationYoY.toFixed(1)} %`}
        </span>{" "}
        <span className="text-faint">YoY{inflationPeriod}</span>
      </span>
      <span>
        VIX <span className="num text-ink">{macro.vix === null ? "n/a" : macro.vix.toFixed(1)}</span>
      </span>
      <span className={cn("font-medium", tone)}>{regime}</span>
      <span className="flex items-center gap-1.5">
        <span
          className={cn(
            "h-1.5 w-1.5 rounded-full",
            macro.regime === "risk-on" ? "bg-bull" : macro.regime === "risk-off" ? "bg-bear" : "bg-faint",
          )}
        />
        {pick(
          `Einfluss auf Kaufsignale ${effect(adj)} Punkte`,
          `Effect on buy signals ${effect(adj)} points`,
        )}
        <span className="text-faint">
          {pick(
            `(Verkauf ${effect(-adj)})`,
            `(sell ${effect(-adj)})`,
          )}
        </span>
      </span>
      <span className="ml-auto hidden text-faint sm:inline">
        {pick("Stand", "As of")} {macro.asOf ?? "–"}
      </span>
    </div>
  );
}
