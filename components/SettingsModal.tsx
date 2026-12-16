"use client";

import type { ProviderInfo, StrategyId } from "@/lib/types";
import type { AppSettings, ChartMode } from "@/lib/settings";
import { DEFAULT_SETTINGS, POLL_OPTIONS } from "@/lib/settings";
import { STRATEGY_COPY } from "@/engine/strategies/scoring";
import { cn, fmtDuration } from "@/lib/format";
import { useI18n } from "@/lib/i18n/provider";
import { coverageLabel, delayLabel, noteLabel } from "@/lib/i18n/labels";
import { strategyLabel } from "@/lib/i18n/engine";
import { CloseIcon } from "@/components/icons";

const STRATEGY_IDS: StrategyId[] = [
  "trend-pullback",
  "breakout-volume",
  "mean-reversion",
  "relative-strength",
];

export function SettingsModal({
  open,
  settings,
  provider,
  onChange,
  onClose,
}: {
  open: boolean;
  settings: AppSettings;
  provider: ProviderInfo | null;
  onChange: (next: AppSettings) => void;
  onClose: () => void;
}) {
  const { pick, locale } = useI18n();
  if (!open) return null;

  const mode = provider?.mode ?? "demo";
  const modeLabel =
    mode === "live"
      ? pick("Live-API", "Live API")
      : mode === "demo-fallback"
        ? pick("Demo-Ersatz", "Demo fallback")
        : pick("Demo-Stream", "Demo stream");

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-black/70 px-3 py-10 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={pick("Strategie- und Daten-Einstellungen", "Strategy and data settings")}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[560px] rounded-md border border-hair bg-panel shadow-panel">
        <div className="flex items-center justify-between border-b border-hair px-4 py-3">
          <div>
            <h2 className="text-md font-semibold text-ink">
              {pick("Strategie & Daten", "Strategy & data settings")}
            </h2>
            <p className="text-2xs text-faint">
              {pick(
                "Datenzugriff nur auf dem Server · Keys erreichen den Browser nie",
                "Server-side data access · keys never reach the browser",
              )}
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label={pick("Einstellungen schließen", "Close settings")}
            className="rounded p-1.5 text-muted hover:bg-elevated hover:text-ink"
          >
            <CloseIcon />
          </button>
        </div>

        <div className="space-y-5 px-4 py-4">
          <section>
            <h3 className="mb-2 text-2xs font-semibold uppercase tracking-wider text-faint">
              {pick("Datenquelle", "Data source")}
            </h3>
            <div className="rounded border border-hair bg-panelAlt p-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-ink">
                  {provider?.label ?? "Demo feed"}
                </span>
                <span
                  className={cn(
                    "rounded border px-1.5 py-0.5 text-2xs font-semibold uppercase",
                    mode === "live"
                      ? "border-bull/40 bg-bull/10 text-bull"
                      : "border-accent/40 bg-accent/10 text-accent",
                  )}
                >
                  {modeLabel}
                </span>
              </div>
              <dl className="mt-2 grid grid-cols-[92px_1fr] gap-x-2 gap-y-1 text-2xs">
                <dt className="text-faint">{pick("Quelle", "Source")}</dt>
                <dd className="text-muted">{provider?.source ?? "—"}</dd>
                <dt className="text-faint">{pick("Aktualität", "Freshness")}</dt>
                <dd className="text-muted">
                  {provider ? delayLabel(provider.delay, locale) : "—"}
                </dd>
                <dt className="text-faint">{pick("Tarif-Limits", "Plan limits")}</dt>
                <dd className="leading-relaxed text-muted">
                  {coverageLabel(provider?.coverage, locale)}
                </dd>
              </dl>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                {noteLabel(provider?.note, locale)}
              </p>
              <p className="mt-2 text-2xs leading-relaxed text-faint">
                {pick(
                  "Kostenlose Adapter, Keys in .env.local: ALPACA_API_KEY_ID + ALPACA_API_SECRET_KEY, TWELVEDATA_API_KEY, TIINGO_API_TOKEN. Kostenpflichtig: POLYGON_API_KEY, FINNHUB_API_KEY, ALPHAVANTAGE_API_KEY. MARKET_DATA_PROVIDER legt eine Quelle fest; sonst gewinnt ein kostenloser Key, danach der keyfreie öffentliche Feed. Für echte Kurse ist kein Key nötig. MARKET_DATA_PROVIDER=demo oder FORCE_DEMO_MODE=true liefert synthetische Daten. Fundamentaldaten kommen aus SEC-EDGAR-Berichten (kein Key). Nachrichten liefern Yahoo Finance RSS und Stocktwits; Finnhub ergänzt weitere Meldungen.",
                  "Free adapters, keys in .env.local: ALPACA_API_KEY_ID + ALPACA_API_SECRET_KEY, TWELVEDATA_API_KEY, TIINGO_API_TOKEN. Paid: POLYGON_API_KEY, FINNHUB_API_KEY, ALPHAVANTAGE_API_KEY. Set MARKET_DATA_PROVIDER to pin one source; otherwise a free key wins, then the keyless public feed. No key is needed for real prices. MARKET_DATA_PROVIDER=demo or FORCE_DEMO_MODE=true gives synthetic data. Fundamentals come from SEC EDGAR filings (no key). News use Yahoo Finance RSS and Stocktwits; Finnhub adds more headlines when a key exists.",
                )}
              </p>
            </div>
          </section>

          <section>
            <h3 className="mb-2 text-2xs font-semibold uppercase tracking-wider text-faint">
              {pick("Aktualisierungsrate", "Refresh rate")}
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {POLL_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  onClick={() => onChange({ ...settings, pollMs: option.value })}
                  className={cn(
                    "rounded border px-2.5 py-1 text-xs",
                    settings.pollMs === option.value
                      ? "border-accent/60 bg-accent/15 text-ink"
                      : "border-hair bg-panelAlt text-muted hover:text-ink",
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
            {provider && (
              <p className="mt-1.5 text-2xs text-faint">
                {pick("Auto-Aktualisierung: alle", "Auto refresh: every")}{" "}
                <span className="num text-muted">{fmtDuration(provider.pollMs / 1000)}</span>{" "}
                ({pick("Cache", "cache")}{" "}
                <span className="num text-muted">{fmtDuration(provider.cacheTtlSeconds)}</span>) —{" "}
                {provider.mode !== "live"
                  ? pick(
                      "der Demo-Stream hat kein Anbieter-Budget und aktualisiert nach eigenem Takt.",
                      "the demo stream has no vendor budget, so it refreshes on its own schedule.",
                    )
                  : provider.id === "public"
                    ? pick(
                        `ein vorsichtiges Budget für den keyfreien ${provider.source}-Feed. Eine schnellere Wahl wird auf diesen Wert angehoben.`,
                        `a conservative request budget for the keyless ${provider.source} feed. A faster choice is lifted to this value.`,
                      )
                    : pick(
                        `abgeleitet aus den ${provider.source}-Tariflimits. Eine schnellere Wahl wird auf diesen Wert angehoben, damit das Budget nicht überschritten wird.`,
                        `derived from the ${provider.source} plan limits. A faster choice is lifted to this value, so the vendor budget is not exceeded.`,
                      )}
              </p>
            )}
            <p className="mt-1.5 text-2xs text-faint">
              {pick(
                "Das Polling läuft im Browser und liest den gecachten Server-Proxy, damit die Anbieter-Limits geschützt bleiben.",
                "Polling runs in the browser and reads the cached backend proxy, so vendor rate limits stay protected.",
              )}
            </p>
          </section>

          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-2xs font-semibold uppercase tracking-wider text-faint">
                {pick("Strategie-Gewichte", "Strategy weights")}
              </h3>
              <button
                onClick={() => onChange({ ...settings, weights: { ...DEFAULT_SETTINGS.weights } })}
                className="text-2xs text-muted underline-offset-2 hover:text-ink hover:underline"
              >
                {pick("Zurücksetzen", "Reset")}
              </button>
            </div>
            <div className="space-y-3">
              {STRATEGY_IDS.map((id) => (
                <div key={id}>
                  <div className="mb-1 flex items-baseline justify-between gap-2">
                    <span className="text-xs text-ink" title={STRATEGY_COPY[id].blurb}>
                      {strategyLabel(id, locale)}
                    </span>
                    <span className="num text-2xs text-muted">
                      ×{settings.weights[id].toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1.5}
                    step={0.25}
                    value={settings.weights[id]}
                    aria-label={`${strategyLabel(id, locale)} ${pick("Gewicht", "weight")}`}
                    onChange={(event) =>
                      onChange({
                        ...settings,
                        weights: { ...settings.weights, [id]: Number(event.target.value) },
                      })
                    }
                    className="h-1 w-full cursor-pointer appearance-none rounded bg-hair accent-accent"
                  />
                </div>
              ))}
            </div>
            <p className="mt-1.5 text-2xs text-faint">
              {pick(
                "Die Gewichte skalieren jeden Strategie-Score, bevor der Gesamtscore von 0 bis 100 entsteht. 0 deaktiviert eine Strategie.",
                "Weights rescale each strategy score before the composite 0–100 signal score is built. Set 0 to disable a strategy.",
              )}
            </p>
          </section>

          <section>
            <h3 className="mb-2 text-2xs font-semibold uppercase tracking-wider text-faint">
              {pick("Standard-Detailchart", "Default detail chart")}
            </h3>
            <div className="flex gap-1.5">
              {([
                { id: "overlay", label: pick("Signal-Overlay", "Signal overlay") },
                { id: "tradingview", label: "TradingView" },
              ] as { id: ChartMode; label: string }[]).map((option) => (
                <button
                  key={option.id}
                  onClick={() => onChange({ ...settings, defaultChart: option.id })}
                  className={cn(
                    "rounded border px-2.5 py-1 text-xs",
                    settings.defaultChart === option.id
                      ? "border-accent/60 bg-accent/15 text-ink"
                      : "border-hair bg-panelAlt text-muted hover:text-ink",
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </section>

          <p className="border-t border-hair pt-3 text-2xs leading-relaxed text-faint">
            {pick(
              "Signal Desk ist ein Analysewerkzeug. Alle Scores und Level kommen aus konfigurierbaren Regeln auf öffentlichen Marktdaten und sind keine Anlageberatung. Prüfe selbst und manage das Risiko.",
              "Signal Desk is an analytical research tool. All scores and levels come from configurable rules on public market data and are not investment advice. Do your own research and manage risk.",
            )}
          </p>
        </div>
      </div>
    </div>
  );
}
