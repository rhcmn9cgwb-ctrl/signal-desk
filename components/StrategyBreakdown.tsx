"use client";

import type { SignalResult } from "@/lib/types";
import { cn, fmtPct } from "@/lib/format";
import { STRATEGY_COPY } from "@/engine/strategies/scoring";
import { useI18n } from "@/lib/i18n/provider";

const BLURB_DE: Record<string, string> = {
  "trend-pullback":
    "Rückzug an die dynamische Unterstützung kaufen, solange höhere Tiefs halten; Ausstieg bei Strukturverlust.",
  "breakout-volume":
    "Ausbruch aus der Range nach oben oder unten, bestätigt durch überdurchschnittliches Volumen.",
  "mean-reversion": "Übertriebene Bewegungen an statistischen Extremen mit Wendesignal handeln.",
  "relative-strength": "Stärke gegenüber dem S&P 500 plus Nachrichten- und Gewinnimpulse.",
};

export function StrategyBreakdown({ analysis }: { analysis: SignalResult }) {
  const { pick } = useI18n();
  return (
    <div className="space-y-1.5">
      {analysis.strategies.map((strategy) => {
        const passed = strategy.rules.filter((rule) => rule.passed).length;
        return (
          <details
            key={strategy.id}
            className="group rounded border border-hair bg-panelAlt/50"
            open={strategy.id === analysis.activeStrategyId}
          >
            <summary className="flex cursor-pointer list-none items-center gap-2 px-2.5 py-2">
              <span
                className={cn(
                  "h-1.5 w-1.5 shrink-0 rounded-full",
                  strategy.triggered
                    ? analysis.side === "buy"
                      ? "bg-bull"
                      : "bg-bear"
                    : "bg-faint",
                )}
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs text-ink">
                  {strategy.shortName}
                  {strategy.id === analysis.activeStrategyId && (
                    <span className="ml-1.5 rounded bg-accent/15 px-1 py-px text-[9px] font-semibold uppercase text-accent">
                      {pick("aktiv", "active")}
                    </span>
                  )}
                </span>
                <span className="block text-2xs text-faint">
                  {passed}/{strategy.rules.length} {pick("Regeln", "rules")} · {
                    strategy.triggered ? pick("ausgelöst", "triggered") : pick("nicht ausgelöst", "not triggered")
                  }
                </span>
              </span>
              <span className="num text-xs font-semibold text-muted">{strategy.score}</span>
              <span className="h-1 w-10 overflow-hidden rounded bg-hair">
                <span
                  className={cn("block h-full rounded", strategy.triggered ? (analysis.side === "buy" ? "bg-bull" : "bg-bear") : "bg-faint")}
                  style={{ width: `${strategy.score}%` }}
                />
              </span>
            </summary>
            <div className="border-t border-hair px-2.5 py-2">
              <p className="mb-2 text-2xs leading-relaxed text-faint">
                {pick(BLURB_DE[strategy.id] ?? STRATEGY_COPY[strategy.id].blurb, STRATEGY_COPY[strategy.id].blurb)}
              </p>
              <ul className="space-y-1">
                {strategy.rules.map((rule) => (
                  <li key={rule.id} className="flex gap-1.5 text-2xs">
                    <span className={rule.passed ? "text-bull" : "text-faint"}>
                      {rule.passed ? "✓" : "✕"}
                    </span>
                    <span className="min-w-0">
                      <span className={rule.passed ? "text-muted" : "text-faint"}>{rule.label}</span>
                      <span className="block text-faint">{rule.detail}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </details>
        );
      })}

      <div className="mt-3 rounded border border-hair bg-panelAlt/50 px-2.5 py-2">
        <h4 className="mb-1 text-2xs font-semibold uppercase tracking-wide text-faint">
          {pick("Relative Stärke", "Relative strength")}
        </h4>
        <div className="grid grid-cols-3 gap-2 text-2xs">
          <div>
            <div className="text-faint">20-Bar-Spread</div>
            <div
              className={cn(
                "num text-xs",
                analysis.relativeStrength.spread >= 0 ? "text-bull" : "text-bear",
              )}
            >
              {fmtPct(analysis.relativeStrength.spread)}
            </div>
          </div>
          <div>
            <div className="text-faint">{pick("Aktie 20 Bars", "Stock 20-bar")}</div>
            <div className="num text-xs text-muted">
              {fmtPct(analysis.relativeStrength.symbolReturn20)}
            </div>
          </div>
          <div>
            <div className="text-faint">SPY 20 Bars</div>
            <div className="num text-xs text-muted">
              {fmtPct(analysis.relativeStrength.benchmarkReturn20)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
