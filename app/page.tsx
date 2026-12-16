"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Interval, ProviderInfo, SignalSide, WatchlistSortKey } from "@/lib/types";
import { DEFAULT_SETTINGS, loadSettings, persistSettings } from "@/lib/settings";
import type { AppSettings, ChartMode } from "@/lib/settings";
import { DEFAULT_SORT, filterSignals, sortSignals } from "@/lib/watchlist";
import type { SortState } from "@/lib/watchlist";
import { useDetail, useWatchlist } from "@/hooks/useMarketData";
import { localizeAnalysis, strategyLabel } from "@/lib/i18n/engine";
import { cn, fmtPct, fmtPrice } from "@/lib/format";
import { TopBar } from "@/components/TopBar";
import { WatchlistPanel } from "@/components/WatchlistPanel";
import { DetailPanel } from "@/components/DetailPanel";
import { SettingsModal } from "@/components/SettingsModal";
import { STRATEGY_COPY } from "@/engine/strategies/scoring";
import { InfoIcon } from "@/components/icons";
import { MacroStrip } from "@/components/MacroStrip";
import { useI18n } from "@/lib/i18n/provider";
import { delayLabel } from "@/lib/i18n/labels";

export default function HomePage() {
  const { pick, locale } = useI18n();
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [timeframe, setTimeframe] = useState<Interval>("1D");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [chartMode, setChartMode] = useState<ChartMode>(DEFAULT_SETTINGS.defaultChart);
  const [sorts, setSorts] = useState<Record<SignalSide, SortState>>({
    buy: { ...DEFAULT_SORT },
    sell: { ...DEFAULT_SORT },
  });

  useEffect(() => {
    const loaded = loadSettings();
    setSettings(loaded);
    setChartMode(loaded.defaultChart);
  }, []);

  useEffect(() => {
    persistSettings(settings);
  }, [settings]);

  // The active vendor sets the floor: a free plan may need a much slower poll than the user picked.
  const [providerPollMs, setProviderPollMs] = useState(0);
  const effectivePollMs = Math.max(settings.pollMs, providerPollMs);

  const { data, loading, refreshing, error, refresh } = useWatchlist(
    timeframe,
    settings.weights,
    effectivePollMs,
  );
  const detail = useDetail(selected, timeframe, settings.weights);

  useEffect(() => {
    const next = data?.provider?.pollMs ?? 0;
    setProviderPollMs((prev) => (prev === next ? prev : next));
  }, [data?.provider?.pollMs]);

  const buyRows = useMemo(
    () =>
      sortSignals(filterSignals(data?.buys ?? [], query), sorts.buy).map((row) =>
        localizeAnalysis(row, locale),
      ),
    [data, query, sorts.buy, locale],
  );
  const sellRows = useMemo(
    () =>
      sortSignals(filterSignals(data?.sells ?? [], query), sorts.sell).map((row) =>
        localizeAnalysis(row, locale),
      ),
    [data, query, sorts.sell, locale],
  );

  const selectedSummary = useMemo(() => {
    if (!selected || !data || data.interval !== timeframe) return null;
    return [...data.buys, ...data.sells].find((row) => row.symbol === selected) ?? null;
  }, [data, selected, timeframe]);

  const handleSort = useCallback((side: SignalSide, key: WatchlistSortKey) => {
    setSorts((prev) => {
      const current = prev[side];
      const direction: SortState["direction"] =
        current.key === key
          ? current.direction === "desc"
            ? "asc"
            : "desc"
          : key === "symbol" || key === "sector"
            ? "asc"
            : "desc";
      return { ...prev, [side]: { key, direction } };
    });
  }, []);

  const avgScore = (rows: typeof buyRows) =>
    rows.length === 0 ? 0 : rows.reduce((sum, row) => sum + row.score, 0) / rows.length;

  const strongestBuy = data?.buys[0];
  const strongestSell = data?.sells[0];
  const total = (data?.buys.length ?? 0) + (data?.sells.length ?? 0);

  return (
    <>
      <TopBar
        market={data?.market ?? null}
        indices={data?.indices ?? []}
        provider={data?.provider ?? null}
        query={query}
        onQuery={setQuery}
        interval={timeframe}
        onInterval={setTimeframe}
        onOpenSettings={() => setSettingsOpen(true)}
        onRefresh={refresh}
        refreshing={refreshing || loading}
        lastUpdate={data?.generatedAt ?? null}
      />

      <div className="border-b border-hair bg-panel/40">
        <div className="mx-auto flex max-w-[1800px] items-center gap-2 px-3 py-1 text-2xs text-faint">
          <InfoIcon width={12} height={12} className="hidden shrink-0 sm:block" />
          <p className="hidden min-w-0 sm:block">
            {pick(
              "Regelbasierte Signal-Recherche auf öffentlichen US-Marktdaten. Nur Analyse — keine Anlageberatung.",
              "Rule-based signal research on public US market data. Analytical only — not investment advice.",
            )}
          </p>
          <span
            className="flex shrink-0 items-center gap-1 sm:ml-auto"
            title={data?.provider ? data.provider.note : "Market data source"}
          >
            <span
              className={cn(
                "h-1 w-1 rounded-full",
                data?.provider.mode === "live"
                  ? "bg-bull"
                  : data?.provider.mode === "demo-fallback"
                    ? "bg-warn"
                    : "bg-accent",
              )}
            />
            <span className="text-muted">
              {data?.provider
                ? `${data.provider.source} · ${delayLabel(data.provider.delay, locale)}`
                : pick("Datenquelle", "Data source")}
            </span>
          </span>
        </div>
      </div>

      <main className="mx-auto max-w-[1800px] px-3 py-3">
        <MacroStrip macro={data?.macro ?? null} />
        <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 rounded border border-hair bg-panel px-3 py-1.5 text-2xs text-faint">
          <span>
            {pick("Universum", "Universe")} <span className="num text-ink">{data?.universeSize ?? 16}</span>
          </span>
          <span>
            {pick("Signale", "Signals")} <span className="num text-ink">{total}</span>
          </span>
          <span className="hidden sm:inline">
            {pick("Stärkster Kauf", "Strongest buy")}{" "}
            {strongestBuy ? (
              <button
                onClick={() => setSelected(strongestBuy.symbol)}
                className="num font-medium text-bull hover:underline"
              >
                {strongestBuy.symbol} {strongestBuy.score}
              </button>
            ) : (
              <span className="text-muted">–</span>
            )}
          </span>
          <span className="hidden sm:inline">
            {pick("Stärkster Verkauf", "Strongest sell")}{" "}
            {strongestSell ? (
              <button
                onClick={() => setSelected(strongestSell.symbol)}
                className="num font-medium text-bear hover:underline"
              >
                {strongestSell.symbol} {strongestSell.score}
              </button>
            ) : (
              <span className="text-muted">–</span>
            )}
          </span>

          <span className="ml-auto flex items-center gap-2 xl:hidden">
            {(data?.indices ?? []).map((index) => (
              <span key={index.symbol} className="num inline-flex items-baseline gap-1">
                <span className="text-muted">{index.symbol}</span>
                <span className={index.changePct >= 0 ? "text-bull" : "text-bear"}>
                  {fmtPct(index.changePct, 1)}
                </span>
              </span>
            ))}
          </span>

          <span
            className="hidden items-center gap-1.5 xl:flex"
            title={data?.provider ? `Source: ${data.provider.label} · ${data.provider.note}` : undefined}
          >
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                data?.provider.mode === "live" ? "bg-bull" : "bg-accent",
              )}
            />
            {data?.provider.mode === "live"
              ? `${data.provider.source} · ${delayLabel(data.provider.delay, locale)}`
              : data?.provider.mode === "demo-fallback"
                ? pick("Demo-Ersatz · simuliert", "Demo fallback · simulated")
                : pick("Demo-Stream · simuliert", "Demo stream · simulated")}
          </span>
        </div>

        {error && !data && (
          <div className="mb-2 rounded border border-bear/30 bg-bear/10 px-3 py-2 text-xs text-bear">
            {error}. {pick("Bitte Server-Log prüfen und erneut versuchen.", "Check the server log and try again.")}
          </div>
        )}

        <div className="grid gap-3 lg:grid-cols-2">
          <WatchlistPanel
            title={pick("Aktive Kaufkandidaten", "Active Buy Candidates")}
            side="buy"
            rows={buyRows}
            selected={selected}
            sort={sorts.buy}
            onSort={(key) => handleSort("buy", key)}
            onSelect={setSelected}
            loading={loading}
            total={data?.buys.length ?? 0}
            avgScore={avgScore(data?.buys ?? [])}
          />
          <WatchlistPanel
            title={pick("Aktive Verkaufs-/Reduktionskandidaten", "Active Sell / Trim Candidates")}
            side="sell"
            rows={sellRows}
            selected={selected}
            sort={sorts.sell}
            onSort={(key) => handleSort("sell", key)}
            onSelect={setSelected}
            loading={loading}
            total={data?.sells.length ?? 0}
            avgScore={avgScore(data?.sells ?? [])}
          />
        </div>

        <section className="mt-3 rounded border border-hair bg-panel px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <h3 className="text-2xs font-semibold uppercase tracking-wider text-faint">
              {pick("Aktive Strategie-Gewichte", "Active strategy weights")}
            </h3>
            {(Object.keys(STRATEGY_COPY) as (keyof typeof STRATEGY_COPY)[]).map((id) => (
              <span key={id} className="text-2xs text-muted" title={STRATEGY_COPY[id].blurb}>
                {strategyLabel(id, locale)}{" "}
                <span className="num text-faint">×{settings.weights[id].toFixed(2)}</span>
              </span>
            ))}
            <button
              onClick={() => setSettingsOpen(true)}
              className="ml-auto text-2xs text-accent hover:underline"
            >
              {pick("Gewichte & Datenquelle anpassen", "Adjust weights & data source")}
            </button>
          </div>
        </section>

        <footer className="mt-3 border-t border-hair px-1 pb-4 pt-3 text-2xs leading-relaxed text-faint">
          <p>
            <span className="text-muted">{pick("Methode:", "Method:")}</span>{" "}
            {pick(
              "EMA/SMA-Stack, RSI + Divergenz, MACD, Bollinger/ATR, VWAP, relatives Volumen, Swing-Struktur, Muster-Heuristiken, relative Stärke gegen SPY, SEC-Fundamentaldaten und die Makro-Lage. Jedes Signal zeigt seine Regeln und einen Score von 0 bis 100.",
              "EMA/SMA stack, RSI + divergence, MACD, Bollinger/ATR, VWAP, relative volume, swing structure, pattern heuristics, relative strength versus SPY, SEC fundamentals and the macro backdrop. Each signal exposes its rules and a 0–100 score.",
            )}
          </p>
          <p className="mt-1">
            <span className="text-muted">{pick("Hinweis:", "Disclaimer:")}</span>{" "}
            {pick(
              "Signal Desk ist ein Recherche- und Lernwerkzeug. Alle Marken, Scores und Ideen sind regelbasierte Meinungen auf öffentlichen Daten, können verzögert oder falsch sein und sind keine Anlageberatung oder Handelsempfehlung. Märkte bergen Risiken; eigene Recherche ist Pflicht.",
              "Signal Desk is a research and education tool. All levels, scores and ideas are rule-based opinions on public data, can be delayed or wrong, and are not investment advice or a recommendation to trade. Markets carry risk; do your own research.",
            )}
          </p>
        </footer>
      </main>

      {selected && (
        <DetailPanel
          summary={selectedSummary}
          detail={detail}
          provider={data?.provider ?? null}
          macro={data?.macro ?? null}
          interval={timeframe}
          chartMode={chartMode}
          onChartMode={setChartMode}
          onClose={() => setSelected(null)}
        />
      )}

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        provider={data?.provider ?? null}
        onChange={setSettings}
        onClose={() => setSettingsOpen(false)}
      />
    </>
  );
}
