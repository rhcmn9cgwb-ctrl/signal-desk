import type { BollingerSnapshot, Candle, IndicatorSnapshot, Interval } from "@/lib/types";
import {
  atr,
  bollinger,
  ema,
  lastFinite,
  macdSeries,
  pctChange,
  relativeVolume,
  rsi,
  sma,
  vwap,
} from "@/engine/technicalAnalysis/indicators";

const SESSION_BARS: Record<Interval, number> = {
  "15m": 26,
  "1h": 7,
  "4h": 6,
  "1D": 0,
  "1W": 0,
};

export function buildIndicatorSnapshot(
  candles: Candle[],
  interval: Interval,
): IndicatorSnapshot {
  const closes = candles.map((c) => c.close);
  const price = closes[closes.length - 1] ?? 0;

  const ema20Series = ema(closes, 20);
  const ema50Series = ema(closes, 50);
  const ema200Series = ema(closes, 200);
  const sma20Series = sma(closes, 20);
  const sma50Series = sma(closes, 50);
  const sma200Series = sma(closes, 200);
  const rsiSeries = rsi(closes, 14);
  const macd = macdSeries(closes);
  const atrSeries = atr(candles, 14);
  const bb = bollinger(closes, 20, 2);

  const lastRsi = lastFinite(rsiSeries);
  const recentRsi = rsiSeries.slice(-11).filter(Number.isFinite);
  const atrValue = atrSeries[atrSeries.length - 1] || price * 0.02;
  const sessionBars = SESSION_BARS[interval];
  const sessionVwap =
    sessionBars > 0 ? vwap(candles.slice(-sessionBars)) : null;

  const lastBand = (series: number[]): number => lastFinite(series);
  const upper = lastBand(bb.upper);
  const lower = lastBand(bb.lower);
  const middle = lastBand(bb.middle);
  const bandwidth = middle > 0 ? ((upper - lower) / middle) * 100 : 0;
  const percentB = upper - lower > 0 ? ((price - lower) / (upper - lower)) * 100 : 50;

  const lookback = candles.slice(-252);
  const high52w = Math.max(...lookback.map((c) => c.high), price);
  const low52w = Math.min(...lookback.map((c) => c.low), price);
  const avgVolume20 =
    candles.slice(-21, -1).reduce((sum, c) => sum + c.volume, 0) /
    Math.max(1, candles.slice(-21, -1).length);

  const bollingerSnapshot: BollingerSnapshot = {
    upper,
    middle,
    lower,
    bandwidth,
    percentB,
  };

  return {
    ema20: lastFinite(ema20Series),
    ema50: lastFinite(ema50Series),
    ema200: lastFinite(ema200Series),
    sma20: lastFinite(sma20Series),
    sma50: lastFinite(sma50Series),
    sma200: lastFinite(sma200Series),
    rsi14: lastRsi,
    rsiPrev: rsiSeries[rsiSeries.length - 2] ?? lastRsi,
    rsiMinLast10: recentRsi.length ? Math.min(...recentRsi) : lastRsi,
    rsiMaxLast10: recentRsi.length ? Math.max(...recentRsi) : lastRsi,
    macd: {
      macd: lastFinite(macd.macd),
      signal: lastFinite(macd.signal),
      histogram: lastFinite(macd.histogram),
      histogramPrev: macd.histogram[macd.histogram.length - 2] ?? 0,
    },
    atr14: atrValue,
    atrPct: price > 0 ? (atrValue / price) * 100 : 0,
    bollinger: bollingerSnapshot,
    vwap: sessionVwap,
    rvol: relativeVolume(candles, 20),
    avgVolume20,
    return20: pctChange(closes[closes.length - 21] ?? closes[0], price),
    return5: pctChange(closes[closes.length - 6] ?? closes[0], price),
    high52w,
    low52w,
    pctFrom52wHigh: high52w > 0 ? ((price - high52w) / high52w) * 100 : 0,
    atrSeries: atrSeries.filter(Number.isFinite).slice(-60),
  };
}

export function buildRsiSeries(candles: Candle[]): number[] {
  return rsi(candles.map((c) => c.close), 14);
}
