/**
 * Chart-pattern and price-action heuristics.
 * Every detector returns plain data so it can be shown in the UI and tested.
 */
import type { Candle, LevelZone, PatternHit, StructureSnapshot } from "@/lib/types";
import { atr, ema, mean, rsi } from "@/engine/technicalAnalysis/indicators";

export interface SwingPoint {
  index: number;
  price: number;
  kind: "high" | "low";
}

/** Fractal swing detection with a configurable wing size. */
export function findSwings(candles: Candle[], wing = 2): SwingPoint[] {
  const swings: SwingPoint[] = [];
  for (let i = wing; i < candles.length - wing; i += 1) {
    let isHigh = true;
    let isLow = true;
    for (let j = 1; j <= wing; j += 1) {
      // Strict comparison keeps flat tops / equal lows from hiding every pivot.
      if (candles[i].high < candles[i - j].high || candles[i].high < candles[i + j].high) {
        isHigh = false;
      }
      if (candles[i].low > candles[i - j].low || candles[i].low > candles[i + j].low) {
        isLow = false;
      }
      if (!isHigh && !isLow) break;
    }
    if (isHigh) swings.push({ index: i, price: candles[i].high, kind: "high" });
    else if (isLow) swings.push({ index: i, price: candles[i].low, kind: "low" });
  }

  // Flat tops / equal lows mark several adjacent bars. Collapse them so one
  // pivot counts once and HH/HL comparisons stay meaningful.
  return swings.filter((swing, i) => {
    const prev = swings[i - 1];
    if (!prev || prev.kind !== swing.kind) return true;
    return Math.abs(prev.price - swing.price) > swing.price * 0.0008;
  });
}

export function detectStructure(candles: Candle[]): StructureSnapshot {
  const swings = findSwings(candles.slice(-90), 2);
  const highs = swings.filter((s) => s.kind === "high").slice(-3);
  const lows = swings.filter((s) => s.kind === "low").slice(-3);
  const higherHighs = highs.length >= 2 && highs.every((h, i) => i === 0 || h.price > highs[i - 1].price);
  const lowerHighs = highs.length >= 2 && highs.every((h, i) => i === 0 || h.price < highs[i - 1].price);
  const higherLows = lows.length >= 2 && lows.every((l, i) => i === 0 || l.price > lows[i - 1].price);
  const lowerLows = lows.length >= 2 && lows.every((l, i) => i === 0 || l.price < lows[i - 1].price);

  const closes = candles.map((c) => c.close);
  const ema50 = ema(closes, 50);
  const ema200 = ema(closes, minLen(closes.length, 200));
  const price = closes[closes.length - 1];
  const e50 = ema50[ema50.length - 1];
  const e200 = ema200[ema200.length - 1];

  let trend: StructureSnapshot["trend"] = "range";
  if (higherHighs || (higherLows && price > e50 && e50 > e200)) trend = "uptrend";
  else if (lowerLows || (lowerHighs && price < e50 && e50 < e200)) trend = "downtrend";

  const label =
    trend === "uptrend"
      ? higherHighs && higherLows
        ? "Uptrend · HH/HL intact"
        : "Uptrend · higher lows"
      : trend === "downtrend"
        ? lowerLows && lowerHighs
          ? "Downtrend · LH/LL intact"
          : "Downtrend · lower highs"
        : "Range / no clear structure";

  return {
    trend,
    label,
    higherHighs,
    higherLows,
    lowerHighs,
    lowerLows,
    swingHigh: highs.length ? highs[highs.length - 1].price : Math.max(...candles.slice(-20).map((c) => c.high)),
    swingLow: lows.length ? lows[lows.length - 1].price : Math.min(...candles.slice(-20).map((c) => c.low)),
  };
}

function minLen(a: number, b: number): number {
  return Math.max(2, Math.min(a, b));
}

/** Cluster swing prices into support/resistance zones. */
export function detectLevels(candles: Candle[], maxLevels = 6): LevelZone[] {
  const recent = candles.slice(-120);
  const price = candles[candles.length - 1].close;
  const swings = findSwings(recent, 2);
  const tolerance = Math.max(atr(candles, 14).at(-1) || price * 0.01, price * 0.004);
  const clusters: { price: number; touches: number; kind: "support" | "resistance" }[] = [];

  for (const swing of swings) {
    const existing = clusters.find((c) => Math.abs(c.price - swing.price) <= tolerance * 1.2);
    if (existing) {
      existing.price = (existing.price * existing.touches + swing.price) / (existing.touches + 1);
      existing.touches += 1;
    } else {
      clusters.push({ price: swing.price, touches: 1, kind: "support" });
    }
  }

  return clusters
    .sort((a, b) => Math.abs(a.price - price) - Math.abs(b.price - price))
    .slice(0, maxLevels)
    .map((c) => ({
      kind: c.price <= price ? ("support" as const) : ("resistance" as const),
      price: c.price,
      strength: Math.max(1, c.touches),
      touches: c.touches,
    }))
    .sort((a, b) => b.price - a.price);
}

export interface PatternInput {
  candles: Candle[];
  rsiSeries: number[];
}

export function detectPatterns({ candles, rsiSeries }: PatternInput): PatternHit[] {
  const hits: PatternHit[] = [];
  if (candles.length < 60) return hits;
  const price = candles[candles.length - 1].close;
  const closes = candles.map((c) => c.close);
  const atr14 = atr(candles, 14).at(-1) || price * 0.01;
  const ema20 = ema(closes, 20).at(-1) || price;
  const ema50 = ema(closes, 50).at(-1) || price;

  // --- Breakout from a 20-bar consolidation -------------------------------
  const prior = candles.slice(-23, -3);
  const priorHigh = Math.max(...prior.map((c) => c.high));
  const priorLow = Math.min(...prior.map((c) => c.low));
  const priorRange = priorHigh - priorLow;
  const tightRange = priorRange < atr14 * 3.2;
  if (price > priorHigh && tightRange) {
    hits.push({
      id: "breakout-range",
      label: "Breakout from range",
      side: "buy",
      confidence: 0.84,
      detail: `Close ${format(price)} cleared the ${format(priorHigh)} range top after a ${format(priorLow)}–${format(priorHigh)} base.`,
    });
  }
  if (price < priorLow && tightRange) {
    hits.push({
      id: "breakdown-range",
      label: "Range breakdown",
      side: "sell",
      confidence: 0.82,
      detail: `Close ${format(price)} lost the ${format(priorLow)} range floor.`,
    });
  }

  // --- Moving-average reclaim / loss --------------------------------------
  const closePrev = candles[candles.length - 2].close;
  const ema20Prev = ema(closes.slice(0, -1), 20).at(-1) || price;
  if (closePrev < ema20Prev && price > ema20) {
    hits.push({
      id: "ema20-reclaim",
      label: "EMA20 reclaim",
      side: "buy",
      confidence: 0.68,
      detail: "Price crossed back above the 20-EMA, momentum turning up.",
    });
  }
  if (closePrev > ema20Prev && price < ema20) {
    hits.push({
      id: "ema20-loss",
      label: "EMA20 loss",
      side: "sell",
      confidence: 0.66,
      detail: "Price closed below the 20-EMA, short-term trend damaged.",
    });
  }
  if (price > ema50 && price < ema50 * 1.02 && price > ema20) {
    hits.push({
      id: "ema-stack",
      label: "Trend continuation",
      side: "buy",
      confidence: 0.6,
      detail: "Price holds above the 50-EMA and the 20-EMA in an intact uptrend.",
    });
  }

  // --- RSI divergence -----------------------------------------------------
  const swings = findSwings(candles.slice(-80), 2);
  const idxOffset = candles.length - 80;
  const highs = swings.filter((s) => s.kind === "high").slice(-2);
  const lows = swings.filter((s) => s.kind === "low").slice(-2);
  if (highs.length === 2) {
    const [a, b] = highs;
    const rsiA = rsiSeries[idxOffset + a.index];
    const rsiB = rsiSeries[idxOffset + b.index];
    if (Number.isFinite(rsiA) && Number.isFinite(rsiB) && b.price > a.price && rsiB < rsiA - 2) {
      hits.push({
        id: "bearish-divergence",
        label: "Bearish RSI divergence",
        side: "sell",
        confidence: 0.72,
        detail: `Higher price high (${format(a.price)} → ${format(b.price)}) with lower RSI (${rsiA.toFixed(0)} → ${rsiB.toFixed(0)}).`,
      });
    }
  }
  if (lows.length === 2) {
    const [a, b] = lows;
    const rsiA = rsiSeries[idxOffset + a.index];
    const rsiB = rsiSeries[idxOffset + b.index];
    if (Number.isFinite(rsiA) && Number.isFinite(rsiB) && b.price < a.price && rsiB > rsiA + 2) {
      hits.push({
        id: "bullish-divergence",
        label: "Bullish RSI divergence",
        side: "buy",
        confidence: 0.72,
        detail: `Lower price low (${format(a.price)} → ${format(b.price)}) with higher RSI (${rsiA.toFixed(0)} → ${rsiB.toFixed(0)}).`,
      });
    }
  }

  // --- Candlestick reversal patterns -------------------------------------
  const candle = candles[candles.length - 1];
  const prev = candles[candles.length - 2];
  const body = Math.abs(candle.close - candle.open);
  const prevBody = Math.abs(prev.close - prev.open);
  const range = Math.max(candle.high - candle.low, 1e-9);
  const upperWick = candle.high - Math.max(candle.open, candle.close);
  const lowerWick = Math.min(candle.open, candle.close) - candle.low;

  if (candle.close > candle.open && prev.close < prev.open && candle.close > prev.open && candle.open <= prev.close && body > prevBody) {
    hits.push({
      id: "bullish-engulfing",
      label: "Bullish engulfing",
      side: "buy",
      confidence: 0.64,
      detail: "Current bar fully engulfs the prior down bar on strong close.",
    });
  }
  if (candle.close < candle.open && prev.close > prev.open && candle.close < prev.open && candle.open >= prev.close && body > prevBody) {
    hits.push({
      id: "bearish-engulfing",
      label: "Bearish engulfing",
      side: "sell",
      confidence: 0.64,
      detail: "Current bar fully engulfs the prior up bar on weak close.",
    });
  }
  if (lowerWick > body * 2 && lowerWick > upperWick * 2 && range > atr14 * 0.6) {
    hits.push({
      id: "hammer",
      label: "Hammer / rejection",
      side: "buy",
      confidence: 0.58,
      detail: "Long lower wick shows demand absorbing the dip.",
    });
  }
  if (upperWick > body * 2 && upperWick > lowerWick * 2 && range > atr14 * 0.6) {
    hits.push({
      id: "shooting-star",
      label: "Shooting star / fade",
      side: "sell",
      confidence: 0.58,
      detail: "Long upper wick shows supply capping the rally.",
    });
  }

  // --- Compression / expansion -------------------------------------------
  const atrSeries = atr(candles, 14).filter(Number.isFinite);
  if (atrSeries.length > 20) {
    const recentAtr = mean(atrSeries.slice(-5));
    const baseAtr = mean(atrSeries.slice(-40, -10));
    if (baseAtr > 0 && recentAtr / baseAtr < 0.65) {
      hits.push({
        id: "vol-compression",
        label: "Volatility compression",
        side: "neutral",
        confidence: 0.7,
        detail: "ATR contracted versus its 30-bar baseline - breakout risk is elevated.",
      });
    }
  }

  // --- Overextension ------------------------------------------------------
  const rsiNow = rsiSeries[rsiSeries.length - 1];
  if (Number.isFinite(rsiNow) && rsiNow > 74 && price > ema20 * 1.06) {
    hits.push({
      id: "overbought-extended",
      label: "Overbought extension",
      side: "sell",
      confidence: 0.62,
      detail: `RSI ${rsiNow.toFixed(0)} with price ${((price / ema20 - 1) * 100).toFixed(1)}% above EMA20.`,
    });
  }
  if (Number.isFinite(rsiNow) && rsiNow < 28 && price < ema20 * 0.94) {
    hits.push({
      id: "oversold-extension",
      label: "Oversold flush",
      side: "buy",
      confidence: 0.62,
      detail: `RSI ${rsiNow.toFixed(0)} with price ${((price / ema20 - 1) * 100).toFixed(1)}% below EMA20.`,
    });
  }

  return hits;
}

function format(value: number): string {
  return value.toFixed(2);
}

export function rsiDivergenceSeries(candles: Candle[]): number[] {
  return rsi(candles.map((c) => c.close), 14);
}
