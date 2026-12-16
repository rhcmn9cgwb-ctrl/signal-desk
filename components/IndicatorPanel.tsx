import type { SignalResult } from "@/lib/types";
import type { Fundamentals } from "@/lib/fundamentals";
import { cn, fmtCompact, fmtPct, fmtPrice } from "@/lib/format";
import { useI18n } from "@/lib/i18n/provider";

function Tile({
  label,
  value,
  hint,
  tone = "neutral",
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "neutral" | "bull" | "bear" | "accent";
}) {
  return (
    <div className="rounded border border-hair bg-panelAlt/50 px-2.5 py-2">
      <div className="text-2xs uppercase tracking-wide text-faint">{label}</div>
      <div
        className={cn(
          "num mt-0.5 text-md",
          tone === "bull"
            ? "text-bull"
            : tone === "bear"
              ? "text-bear"
              : tone === "accent"
                ? "text-accent"
                : "text-ink",
        )}
      >
        {value}
      </div>
      {hint && <div className="text-2xs text-faint">{hint}</div>}
    </div>
  );
}

export function IndicatorPanel({
  analysis,
  fundamentals,
}: {
  analysis: SignalResult;
  fundamentals: Fundamentals | null;
}) {
  const { pick } = useI18n();
  const i = analysis.indicators;
  const price = analysis.quote.price;
  const dist = (level: number) => ((price - level) / level) * 100;
  const rsiTone = i.rsi14 >= 70 ? "bear" : i.rsi14 <= 30 ? "bull" : "neutral";
  const macdPositive = i.macd.histogram >= 0;

  const supports = analysis.levels.filter((l) => l.kind === "support").slice(0, 3);
  const resistances = analysis.levels.filter((l) => l.kind === "resistance").slice(0, 3);

  return (
    <div className="space-y-4">
      <div>
        <h3 className="mb-1.5 text-2xs font-semibold uppercase tracking-wider text-faint">
          {pick("Indikatoren", "Indicators")}
        </h3>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          <Tile label="EMA 20" value={fmtPrice(i.ema20)} hint={`${fmtPct(dist(i.ema20))} ${pick("vs. Kurs", "vs price")}`} />
          <Tile label="EMA 50" value={fmtPrice(i.ema50)} hint={`${fmtPct(dist(i.ema50))} ${pick("vs. Kurs", "vs price")}`} />
          <Tile label="EMA 200" value={fmtPrice(i.ema200)} hint={`${fmtPct(dist(i.ema200))} ${pick("vs. Kurs", "vs price")}`} />
          <Tile
            label="RSI (14)"
            value={i.rsi14.toFixed(1)}
            hint={`${pick("zuvor", "Prior")} ${i.rsiPrev.toFixed(1)} · 10 ${pick("Bars", "bars")} ${i.rsiMinLast10.toFixed(0)}–${i.rsiMaxLast10.toFixed(0)}`}
            tone={rsiTone}
          />
          <Tile
            label={pick("MACD-Histogramm", "MACD histogram")}
            value={`${macdPositive ? "+" : ""}${i.macd.histogram.toFixed(2)}`}
            hint={`MACD ${i.macd.macd.toFixed(2)} · ${pick("Signal", "signal")} ${i.macd.signal.toFixed(2)}`}
            tone={macdPositive ? "bull" : "bear"}
          />
          <Tile
            label="ATR (14)"
            value={fmtPrice(i.atr14)}
            hint={`${i.atrPct.toFixed(2)}% ${pick("vom Kurs", "of price")}`}
          />
          <Tile
            label="RVOL"
            value={`${i.rvol.toFixed(2)}×`}
            hint={`${pick("Ø Volumen", "Avg vol")} ${fmtCompact(i.avgVolume20)}`}
            tone={i.rvol >= 1.5 ? "accent" : "neutral"}
          />
          <Tile
            label="Bollinger %B"
            value={`${i.bollinger.percentB.toFixed(0)}%`}
            hint={`${pick("Bandbreite", "Bandwidth")} ${i.bollinger.bandwidth.toFixed(1)}%`}
          />
          <Tile
            label="VWAP"
            value={i.vwap ? fmtPrice(i.vwap) : "n/a"}
            hint={
              i.vwap
                ? `${fmtPct(dist(i.vwap))} ${pick("vs. Kurs", "vs price")}`
                : pick("Tageskerzen: kein Session-VWAP", "Daily bars: no session VWAP")
            }
          />
          <Tile
            label={pick("20-Bar-Rendite", "20-bar return")}
            value={fmtPct(i.return20)}
            hint={`5-bar ${fmtPct(i.return5)}`}
            tone={i.return20 >= 0 ? "bull" : "bear"}
          />
          <Tile
            label={pick("Range-Hoch", "Range high")}
            value={fmtPrice(i.high52w)}
            hint={`${fmtPct(i.pctFrom52wHigh)} ${pick("vom Hoch", "from high")}`}
          />
          <Tile
            label={pick("Volumen", "Volume")}
            value={fmtCompact(analysis.quote.volume)}
            hint={`${pick("Kerze", "Bar")} ${analysis.interval} · ${analysis.exchange}`}
          />
        </div>
      </div>

      <div>
        <h3 className="mb-1.5 text-2xs font-semibold uppercase tracking-wider text-faint">
          {pick("Chartmuster & Kursaktion", "Chart patterns & price action")}
        </h3>
        {analysis.patterns.length === 0 ? (
          <p className="rounded border border-hair bg-panelAlt/40 px-2.5 py-2 text-2xs text-faint">
            {pick(
              "Kein Muster mit hoher Sicherheit in diesem Zeitrahmen.",
              "No high-confidence pattern detected on this timeframe.",
            )}
          </p>
        ) : (
          <ul className="space-y-1">
            {analysis.patterns.map((pattern) => (
              <li
                key={pattern.id}
                className="flex items-start gap-2 rounded border border-hair bg-panelAlt/40 px-2.5 py-1.5"
              >
                <span
                  className={cn(
                    "mt-1 h-1.5 w-1.5 shrink-0 rounded-full",
                    pattern.side === "buy"
                      ? "bg-bull"
                      : pattern.side === "sell"
                        ? "bg-bear"
                        : "bg-faint",
                  )}
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-xs text-ink">{pattern.label}</span>
                    <span className="num text-2xs text-faint">
                      confidence {(pattern.confidence * 100).toFixed(0)}%
                    </span>
                  </div>
                  <p className="text-2xs leading-relaxed text-faint">{pattern.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <h3 className="mb-1.5 text-2xs font-semibold uppercase tracking-wider text-faint">
            {pick("Wichtige Unterstützung", "Key support")}
          </h3>
          {supports.length === 0 ? (
            <p className="text-2xs text-faint">
              {pick("Keine gebündelte Unterstützung in der Nähe.", "No clustered support nearby.")}
            </p>
          ) : (
            <ul className="space-y-1">
              {supports.map((level, index) => (
                <li
                  key={`sup-${index}`}
                  className="num flex items-center justify-between rounded border border-hair bg-panelAlt/40 px-2 py-1 text-xs"
                >
                  <span className="text-bull">{fmtPrice(level.price)}</span>
                  <span className="text-2xs text-faint">
                    {fmtPct(dist(level.price))} · {level.touches} touches
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <h3 className="mb-1.5 text-2xs font-semibold uppercase tracking-wider text-faint">
            {pick("Wichtiger Widerstand", "Key resistance")}
          </h3>
          {resistances.length === 0 ? (
            <p className="text-2xs text-faint">
              {pick("Kein gebündelter Widerstand in der Nähe.", "No clustered resistance nearby.")}
            </p>
          ) : (
            <ul className="space-y-1">
              {resistances.map((level, index) => (
                <li
                  key={`res-${index}`}
                  className="num flex items-center justify-between rounded border border-hair bg-panelAlt/40 px-2 py-1 text-xs"
                >
                  <span className="text-bear">{fmtPrice(level.price)}</span>
                  <span className="text-2xs text-faint">
                    {fmtPct(dist(level.price))} · {level.touches} touches
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {fundamentals && (
        <div>
          <div className="mb-1.5 flex flex-wrap items-baseline gap-2">
            <h3 className="text-2xs font-semibold uppercase tracking-wider text-faint">
              {pick("Fundamentaldaten", "Fundamentals")}
            </h3>
            <span
              className={cn(
                "rounded border px-1 py-px text-2xs",
                fundamentals.source === "SEC EDGAR"
                  ? "border-accent/40 text-accent"
                  : "border-warn/40 text-warn",
              )}
            >
              {fundamentals.source === "SEC EDGAR"
                ? pick("live · SEC-Berichte", "live · SEC filings")
                : pick("Referenz-Ersatz", "reference fallback")}
            </span>
            {fundamentals.score !== null && analysis.fundamentalScore !== null && (
              <span className="text-2xs text-faint">
                {pick("Score", "score")} {fundamentals.score > 0 ? "+" : ""}
                {fundamentals.score} → {pick("Signal", "signal")} {analysis.technicalScore} → {analysis.score}
              </span>
            )}
          </div>

          <p className="mb-2 text-2xs leading-relaxed text-muted">{fundamentals.headline}</p>

          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            <Tile
              label={pick("Marktkapitalisierung", "Market cap")}
              value={
                fundamentals.marketCapB === null
                  ? "n/a"
                  : fundamentals.marketCapB >= 1000
                    ? `$${(fundamentals.marketCapB / 1000).toFixed(2)}T`
                    : `$${fundamentals.marketCapB.toFixed(0)}B`
              }
              hint={pick("Aktien × letzter Kurs", "Shares × last price")}
            />
            <Tile
              label="P/E (TTM)"
              value={fundamentals.pe ? fundamentals.pe.toFixed(1) : "n/a"}
              hint={
                fundamentals.epsTtm !== null
                  ? `EPS ${fundamentals.epsTtm.toFixed(2)} TTM`
                  : pick("Kein positives EPS gemeldet", "No positive EPS reported")
              }
            />
            <Tile
              label={pick("Umsatzwachstum", "Revenue growth")}
              value={fundamentals.revenueGrowthPct === null ? "n/a" : fmtPct(fundamentals.revenueGrowthPct, 1)}
              hint={pick("Letztes Quartal, zum Vorjahr", "Latest quarter, year over year")}
              tone={fundamentals.revenueGrowthPct === null ? "neutral" : fundamentals.revenueGrowthPct >= 0 ? "bull" : "bear"}
            />
            <Tile
              label={pick("EPS-Wachstum", "EPS growth")}
              value={fundamentals.epsGrowthPct === null ? "n/a" : fmtPct(fundamentals.epsGrowthPct, 1)}
              hint={pick("Verwässert, zum Vorjahr", "Diluted, year over year")}
              tone={fundamentals.epsGrowthPct === null ? "neutral" : fundamentals.epsGrowthPct >= 0 ? "bull" : "bear"}
            />
            <Tile
              label={pick("Bruttomarge", "Gross margin")}
              value={fundamentals.grossMarginPct === null ? "n/a" : `${fundamentals.grossMarginPct.toFixed(1)}%`}
              hint="Trailing twelve months"
            />
            <Tile
              label={pick("Nettomarge", "Net margin")}
              value={fundamentals.netMarginPct === null ? "n/a" : `${fundamentals.netMarginPct.toFixed(1)}%`}
              hint="Trailing twelve months"
              tone={fundamentals.netMarginPct === null ? "neutral" : fundamentals.netMarginPct >= 0 ? "bull" : "bear"}
            />
            <Tile
              label={pick("Umsatz TTM", "Revenue TTM")}
              value={fundamentals.revenueTtmB === null ? "n/a" : `$${fundamentals.revenueTtmB.toFixed(1)}B`}
              hint={pick("Vier gemeldete Quartale", "Four reported quarters")}
            />
            <Tile
              label={pick("Dividendenrendite", "Dividend yield")}
              value={fundamentals.dividendYieldPct === null ? "n/a" : `${fundamentals.dividendYieldPct.toFixed(2)}%`}
              hint={pick("Gezahlt, letzte vier Quartale", "Declared, trailing four quarters")}
            />
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-2xs text-faint">
            <span>
              {pick("Geschäftsperiode", "Fiscal period")}{" "}
              <span className="num text-muted">{fundamentals.asOf ?? "k. A."}</span>
            </span>
            <span>
              {pick("Eingereicht", "Filed")}{" "}
              <span className="num text-muted">{fundamentals.filedAt ?? "k. A."}</span>
            </span>
            {fundamentals.filingUrl && (
              <a
                href={fundamentals.filingUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="text-accent hover:underline"
              >
                {pick("SEC-Berichte öffnen", "Open SEC filings")}
              </a>
            )}
          </div>
        </div>
      )}

      <div className="rounded border border-hair bg-panelAlt/50 px-2.5 py-2">
        <h3 className="mb-1 text-2xs font-semibold uppercase tracking-wider text-faint">
          {pick("Marktstruktur", "Market structure")}
        </h3>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <span
            className={cn(
              "font-medium",
              analysis.structure.trend === "uptrend"
                ? "text-bull"
                : analysis.structure.trend === "downtrend"
                  ? "text-bear"
                  : "text-muted",
            )}
          >
            {analysis.structure.label}
          </span>
          <span className="text-2xs text-faint">
            {pick("Swing-Hoch", "Swing high")}{" "}
            <span className="num text-muted">{fmtPrice(analysis.structure.swingHigh)}</span>
          </span>
          <span className="text-2xs text-faint">
            {pick("Swing-Tief", "Swing low")}{" "}
            <span className="num text-muted">{fmtPrice(analysis.structure.swingLow)}</span>
          </span>
        </div>
      </div>
    </div>
  );
}
