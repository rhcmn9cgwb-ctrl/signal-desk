"use client";

import { useEffect, useRef } from "react";
import {
  CandlestickSeries,
  ColorType,
  HistogramSeries,
  LineStyle,
  createChart,
  createSeriesMarkers,
} from "lightweight-charts";
import type { SeriesMarker, Time, UTCTimestamp, IChartApi } from "lightweight-charts";
import type { Candle, SignalResult } from "@/lib/types";
import { fmtCompact, fmtPrice, isIntraday } from "@/lib/format";

/**
 * Interactive signal chart built on TradingView's open-source
 * `lightweight-charts`. Unlike the iframe widget, this chart can draw the
 * engine's entry zone, invalidation stop, targets and pattern markers.
 */
const PATTERN_CODES: Record<string, string> = {
  "breakout-range": "BO",
  "breakdown-range": "BD",
  "ema20-reclaim": "REC",
  "ema20-loss": "LOSS",
  "ema-stack": "MA",
  "bearish-divergence": "DIV",
  "bullish-divergence": "DIV",
  "bullish-engulfing": "ENG",
  "bearish-engulfing": "ENG",
  hammer: "HAM",
  "shooting-star": "STAR",
  "vol-compression": "SQZ",
  "overbought-extended": "EXH",
  "oversold-extension": "EXH",
};

function patternCode(id: string): string {
  return PATTERN_CODES[id] ?? "PAT";
}

export function SignalOverlayChart({
  candles,
  analysis,
  height = 380,
}: {
  candles: Candle[];
  analysis: SignalResult | null;
  height?: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || candles.length === 0) return;

    // Explicit width: `autoSize` can leave the canvas at its default 300x150
    // bitmap when the chart is created inside the sliding detail panel.
    const chart = createChart(container, {
      width: Math.max(320, Math.floor(container.clientWidth)),
      height,
      layout: {
        background: { type: ColorType.Solid, color: "#131722" },
        textColor: "#8B93A7",
        fontFamily:
          "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: "rgba(42, 46, 57, 0.4)" },
        horzLines: { color: "rgba(42, 46, 57, 0.4)" },
      },
      rightPriceScale: {
        borderColor: "#2A2E39",
        scaleMargins: { top: 0.08, bottom: 0.08 },
      },
      timeScale: {
        borderColor: "#2A2E39",
        timeVisible: isIntraday(analysis?.interval ?? "1D"),
        secondsVisible: false,
        rightOffset: 8,
      },
      crosshair: {
        mode: 0,
        vertLine: { color: "#5D667A", width: 1, style: LineStyle.Dashed, labelBackgroundColor: "#2A2E39" },
        horzLine: { color: "#5D667A", labelBackgroundColor: "#2A2E39" },
      },
      localization: {
        priceFormatter: (price: number) => price.toFixed(2),
      },
    });
    chartRef.current = chart;

    const series = chart.addSeries(CandlestickSeries, {
      upColor: "#089981",
      downColor: "#F23645",
      borderUpColor: "#089981",
      borderDownColor: "#F23645",
      wickUpColor: "#089981",
      wickDownColor: "#F23645",
      priceFormat: { type: "price", precision: 2, minMove: 0.01 },
    });

    // Volume lives in its own pane so it can never compress the price scale.
    const volumeSeries = chart.addSeries(
      HistogramSeries,
      {
        priceFormat: { type: "volume" },
        priceLineVisible: false,
        lastValueVisible: false,
      },
      1,
    );
    const panes = chart.panes();
    if (panes.length > 1) panes[1].setHeight(64);
    // Hide the volume axis one frame later. Hiding it in the same tick breaks the
    // chart layout in lightweight-charts 5.4 and leaves every canvas blank.
    let removed = false;
    const hideVolumeScale = requestAnimationFrame(() => {
      if (!removed) volumeSeries.priceScale().applyOptions({ visible: false });
    });

    series.setData(
      candles.map((c) => ({
        time: c.time as UTCTimestamp,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      })),
    );
    volumeSeries.setData(
      candles.map((c) => ({
        time: c.time as UTCTimestamp,
        value: c.volume,
        color: c.close >= c.open ? "rgba(8, 153, 129, 0.32)" : "rgba(242, 54, 69, 0.32)",
      })),
    );

    if (analysis) {
      const setup = analysis.tradeSetup;
      const entryMid = (setup.entryLow + setup.entryHigh) / 2;
      const line = (
        price: number,
        title: string,
        color: string,
        style: LineStyle,
        options: { width?: 1 | 2; axisLabel?: boolean } = {},
      ) =>
        series.createPriceLine({
          price,
          color,
          lineWidth: options.width ?? 1,
          lineStyle: style,
          axisLabelVisible: options.axisLabel ?? true,
          title,
        });

      line(setup.tp2, `TP2 ${fmtPrice(setup.tp2)}`, "#089981", LineStyle.Dashed);
      line(setup.tp1, `TP1 ${fmtPrice(setup.tp1)}`, "#26A69A", LineStyle.Dashed);
      line(setup.entryLow, `Entry ${fmtPrice(entryMid)}`, "#2962FF", LineStyle.Solid, { width: 2 });
      line(setup.entryHigh, "", "#2962FF", LineStyle.Solid, { axisLabel: false });
      line(setup.stop, `Stop ${fmtPrice(setup.stop)}`, "#F23645", LineStyle.Dashed, { width: 2 });

      analysis.levels
        .filter((l) => l.kind === "support")
        .slice(0, 1)
        .forEach((l) => line(l.price, "S", "#5D667A", LineStyle.Dotted, { axisLabel: false }));
      analysis.levels
        .filter((l) => l.kind === "resistance")
        .slice(0, 1)
        .forEach((l) => line(l.price, "R", "#5D667A", LineStyle.Dotted, { axisLabel: false }));

      const lastTime = candles[candles.length - 1].time as UTCTimestamp;
      const markers: SeriesMarker<Time>[] = [
        {
          time: lastTime,
          position: analysis.side === "buy" ? "belowBar" : "aboveBar",
          color: analysis.side === "buy" ? "#089981" : "#F23645",
          shape: analysis.side === "buy" ? "arrowUp" : "arrowDown",
          text: `${analysis.side === "buy" ? "BUY" : "SELL"} ${analysis.score}`,
        },
      ];
      const activePatterns = analysis.patterns
        .filter((pattern) => pattern.side !== "neutral")
        .slice(0, 2);
      activePatterns.forEach((pattern, index) => {
        const anchor = candles[Math.max(0, candles.length - 2 - index)];
        if (!anchor) return;
        markers.push({
          time: anchor.time as UTCTimestamp,
          position: pattern.side === "buy" ? "belowBar" : "aboveBar",
          color: pattern.side === "buy" ? "rgba(8,153,129,0.8)" : "rgba(242,54,69,0.8)",
          shape: "circle",
          text: patternCode(pattern.id),
        });
      });
      createSeriesMarkers(series, markers);
    }

    const visible = Math.min(candles.length, 130);
    chart.timeScale().setVisibleLogicalRange({
      from: candles.length - visible,
      to: candles.length + 2,
    });

    const observer = new ResizeObserver((entries) => {
      const width = Math.floor(entries[0]?.contentRect.width ?? 0);
      if (width > 0) chart.applyOptions({ width });
    });
    observer.observe(container);

    return () => {
      removed = true;
      cancelAnimationFrame(hideVolumeScale);
      observer.disconnect();
      chart.remove();
      chartRef.current = null;
    };
  }, [candles, analysis, height]);

  const lastCandle = candles[candles.length - 1];

  return (
    <div className="overflow-hidden rounded-md border border-hair bg-panelAlt">
      <div className="flex items-center justify-between border-b border-hair px-2 py-1 text-2xs">
        <span className="text-muted">
          Signal overlay · <span className="text-faint">lightweight-charts</span>
        </span>
        {lastCandle && (
          <span className="num flex gap-2 text-faint">
            <span>O {fmtPrice(lastCandle.open)}</span>
            <span>H {fmtPrice(lastCandle.high)}</span>
            <span>L {fmtPrice(lastCandle.low)}</span>
            <span className={lastCandle.close >= lastCandle.open ? "text-bull" : "text-bear"}>
              C {fmtPrice(lastCandle.close)}
            </span>
            <span className="hidden sm:inline">V {fmtCompact(lastCandle.volume)}</span>
          </span>
        )}
      </div>
      <div ref={containerRef} className="w-full" style={{ height }} />
      {analysis && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-hair px-2 py-1.5 text-2xs text-faint">
          <span className="flex items-center gap-1">
            <span className="inline-block h-[2px] w-4 bg-accent" /> Entry zone
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-[2px] w-4 bg-bear" /> Invalidation
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-[2px] w-4 bg-bull" /> TP1 / TP2
          </span>
          <span className="flex items-center gap-1">
            <span className="inline-block h-[2px] w-4 bg-faint" /> S / R
          </span>
        </div>
      )}
    </div>
  );
}
