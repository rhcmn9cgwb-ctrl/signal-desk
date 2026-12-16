"use client";

import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n/provider";
import { localizeAnalysis } from "@/lib/i18n/engine";
import { delayLabel, intervalLabelLocalized } from "@/lib/i18n/labels";
import type { Interval, MacroSnapshot, ProviderInfo, SignalResult } from "@/lib/types";
import type { DetailState } from "@/hooks/useMarketData";
import type { Fundamentals } from "@/lib/fundamentals";
import type { ChartMode } from "@/lib/settings";
import {
  cn,
  fmtClock,
  fmtPct,
  fmtPrice,
  intervalLabel,
  tvSymbol,
} from "@/lib/format";
import { ScoreRing } from "@/components/ScoreBar";
import { SidePill } from "@/components/SetupBadge";
import { TradeSetupCard } from "@/components/TradeSetupCard";
import { StrategyBreakdown } from "@/components/StrategyBreakdown";
import { IndicatorPanel } from "@/components/IndicatorPanel";
import { SourcesTab } from "@/components/SourcesTab";
import { SignalOverlayChart } from "@/components/charts/SignalOverlayChart";
import { TradingViewWidget } from "@/components/charts/TradingViewWidget";
import { CloseIcon, ExternalIcon } from "@/components/icons";

type Tab = "overview" | "thesis" | "indicators" | "sources";

const TABS: { id: Tab; de: string; en: string }[] = [
  { id: "overview", de: "Chart & Setup", en: "Chart & setup" },
  { id: "thesis", de: "Warum Signal", en: "Why signal" },
  { id: "indicators", de: "Indikatoren", en: "Indicators" },
  { id: "sources", de: "Quellen", en: "Sources" },
];

export function DetailPanel({
  summary,
  detail,
  provider,
  macro,
  interval,
  chartMode,
  onChartMode,
  onClose,
}: {
  summary: SignalResult | null;
  detail: DetailState;
  provider: ProviderInfo | null;
  macro: MacroSnapshot | null;
  interval: Interval;
  chartMode: ChartMode;
  onChartMode: (mode: ChartMode) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<Tab>("overview");
  const closeRef = useRef<HTMLButtonElement>(null);
  const { pick, locale } = useI18n();
  const sourceAnalysis = detail.analysis ?? summary;
  const analysis = sourceAnalysis
    ? localizeAnalysis(sourceAnalysis, locale, {
        fundamentals: detail.fundamentals,
        macro: detail.macro ?? macro,
      })
    : null;
  const symbol = analysis?.symbol ?? summary?.symbol ?? "";
  const candles = detail.candles;

  useEffect(() => {
    setTab("overview");
  }, [symbol]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    closeRef.current?.focus();
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  if (!symbol) return null;

  const isBuy = analysis ? analysis.side === "buy" : true;

  return (
    <>
      <div
        className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`${symbol} analysis`}
        className="fixed inset-y-0 right-0 z-[60] flex w-full max-w-[780px] animate-slideIn flex-col border-l border-hair bg-panel shadow-panel"
      >
        <div className="border-b border-hair px-4 py-2.5">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <h2 className="num text-lg font-semibold tracking-wide text-ink">{symbol}</h2>
                <span className="truncate text-xs text-muted">{analysis?.name}</span>
                {analysis && (
                  <span className="rounded border border-hair px-1 py-px text-2xs text-faint">
                    {analysis.exchange} · {analysis.sector}
                  </span>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                {analysis && (
                  <>
                    <span className="num text-md font-semibold text-ink">
                      ${fmtPrice(analysis.quote.price)}
                    </span>
                    <span
                      className={cn(
                        "num text-xs font-medium",
                        analysis.quote.changePct >= 0 ? "text-bull" : "text-bear",
                      )}
                    >
                      {analysis.quote.change >= 0 ? "+" : ""}
                      {fmtPrice(analysis.quote.change)} ({fmtPct(analysis.quote.changePct)})
                    </span>
                    <SidePill side={analysis.side} />
                    <span className="rounded border border-hair px-1.5 py-0.5 text-2xs text-muted">
                      {analysis.setupLabel}
                    </span>
                    <span className="text-2xs text-faint">
                      {intervalLabelLocalized(intervalLabel(interval), locale)} ·{" "}
                      {analysis.strategies.filter((s) => s.triggered).length}/
                      {analysis.strategies.length} {pick("Strategien", "strategies")}
                    </span>
                  </>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2">
              {analysis && <ScoreRing score={analysis.score} side={analysis.side} />}
              <button
                ref={closeRef}
                onClick={onClose}
                aria-label={pick("Analyse-Panel schließen", "Close analysis panel")}
                className="rounded p-1.5 text-muted hover:bg-elevated hover:text-ink"
              >
                <CloseIcon />
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-0 overflow-x-auto border-b border-hair px-2">
          {TABS.map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id)}
              aria-pressed={tab === item.id}
              className={cn(
                "relative whitespace-nowrap px-2.5 py-2 text-xs transition-colors",
                tab === item.id
                  ? "text-ink after:absolute after:inset-x-1 after:bottom-0 after:h-[2px] after:rounded-t after:bg-accent"
                  : "text-muted hover:text-ink",
              )}
            >
              {pick(item.de, item.en)}
            </button>
          ))}
          <a
            href={`https://www.tradingview.com/chart/?symbol=${tvSymbol(analysis?.exchange ?? "NASDAQ", symbol)}`}
            target="_blank"
            rel="noreferrer noopener"
            className="ml-auto hidden items-center gap-1 whitespace-nowrap px-2 py-2 text-2xs text-faint hover:text-ink sm:inline-flex"
          >
            TradingView <ExternalIcon width={10} height={10} />
          </a>
        </div>

        <div className="scroll-shadow flex-1 overflow-y-auto px-3 py-3">
          {detail.error && (
            <p className="mb-3 rounded border border-bear/30 bg-bear/10 px-3 py-2 text-xs text-bear">
              {detail.error}
            </p>
          )}

          {tab === "overview" && analysis && (
            <div className="space-y-3">
              <TradeSetupCard setup={analysis.tradeSetup} />

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex overflow-hidden rounded border border-hair">
                  <button
                    onClick={() => onChartMode("overlay")}
                    aria-pressed={chartMode === "overlay"}
                    className={cn(
                      "px-2.5 py-1 text-2xs font-medium",
                      chartMode === "overlay"
                        ? "bg-elevated text-ink"
                        : "bg-panelAlt text-muted hover:text-ink",
                    )}
                  >
                    {pick("Signal-Overlay", "Signal overlay")}
                  </button>
                  <button
                    onClick={() => onChartMode("tradingview")}
                    aria-pressed={chartMode === "tradingview"}
                    className={cn(
                      "border-l border-hair px-2.5 py-1 text-2xs font-medium",
                      chartMode === "tradingview"
                        ? "bg-elevated text-ink"
                        : "bg-panelAlt text-muted hover:text-ink",
                    )}
                  >
                    TradingView
                  </button>
                </div>
                <p className="text-2xs text-faint">
                  {chartMode === "overlay"
                    ? pick("Einstieg, Stop und Ziele aus der Engine.", "Entry, stop and targets drawn from the engine.")
                    : pick("TradingView-Werkzeuge · echte Marktdaten, im Demo-Modus können Level abweichen.", "TradingView toolset · real market data, so levels can differ in demo mode.")}
                </p>
              </div>

              {detail.loading && candles.length === 0 ? (
                <div className="flex h-[380px] animate-pulse items-center justify-center rounded border border-hair bg-panelAlt text-2xs text-faint">
                  {pick("Kerzen werden geladen …", "Loading candles…")}
                </div>
              ) : chartMode === "overlay" ? (
                <SignalOverlayChart candles={candles} analysis={analysis} height={380} />
              ) : (
                <TradingViewWidget
                  symbol={symbol}
                  exchange={analysis.exchange}
                  interval={interval}
                />
              )}

              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {[
                  { label: "RSI", value: analysis.indicators.rsi14.toFixed(1) },
                  { label: "RVOL", value: `${analysis.indicators.rvol.toFixed(2)}×` },
                  { label: "ATR", value: `${analysis.indicators.atrPct.toFixed(2)}%` },
                  { label: "R:R", value: analysis.tradeSetup.riskReward.toFixed(2) },
                ].map((item) => (
                  <div key={item.label} className="rounded border border-hair bg-panelAlt/50 px-2 py-1.5">
                    <div className="text-2xs uppercase tracking-wide text-faint">{item.label}</div>
                    <div className="num text-sm text-ink">{item.value}</div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-hair bg-panelAlt/40 px-2.5 py-1.5 text-2xs text-faint">
                <span title={provider?.coverage}>
                  <span className="text-muted">{pick("Quelle:", "Source:")}</span>{" "}
                  {provider
                    ? `${provider.source} · ${delayLabel(provider.delay, locale)}`
                    : pick("lädt", "loading")}{" "}
                  ·{" "}
                  {intervalLabelLocalized(intervalLabel(interval), locale)} · {pick("erzeugt", "generated")}{" "}
                  {fmtClock(analysis.generatedAt)}
                </span>
                <span>
                  {pick("Nur Analyse · keine Anlageberatung", "Analysis only · not investment advice")}
                </span>
              </div>
            </div>
          )}

          {tab === "thesis" && analysis && (
            <div className="space-y-4">
              <div>
                <h3
                  className={cn(
                    "mb-1.5 text-xs font-semibold uppercase tracking-wide",
                    isBuy ? "text-bull" : "text-bear",
                  )}
                >
                  {pick("Warum", "Why")} {isBuy ? pick("kaufen / aufstocken", "buy / add") : pick("verkaufen / reduzieren", "sell / trim")} — {analysis.setupLabel}
                </h3>
                <ul className="space-y-1.5">
                  {analysis.thesis.map((item, index) => (
                    <li
                      key={index}
                      className="flex gap-2 rounded border border-hair bg-panelAlt/40 px-2.5 py-1.5 text-xs"
                    >
                      <span className={isBuy ? "text-bull" : "text-bear"}>•</span>
                      <span className="leading-relaxed text-muted">{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-warn">
                  {pick("Risiken & Gegensignale", "Risks & counter-signals")}
                </h3>
                <ul className="space-y-1">
                  {analysis.risks.map((item, index) => (
                    <li key={index} className="flex gap-2 text-2xs leading-relaxed text-muted">
                      <span className="text-warn">!</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
                  {pick("Strategie-Scores", "Strategy scores")}
                </h3>
                <StrategyBreakdown analysis={analysis} />
              </div>
            </div>
          )}

          {tab === "indicators" && analysis && (
            <IndicatorPanel
              analysis={analysis}
              fundamentals={detail.fundamentals}
            />
          )}

          {tab === "sources" && <SourcesTab symbol={symbol} />}
        </div>
      </aside>
    </>
  );
}
