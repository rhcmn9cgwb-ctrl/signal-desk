/**
 * Trade setup construction: entry zone, invalidation stop, TP1 / TP2 and R:R.
 * Every branch guarantees:
 *   buy : stop < entryLow <= entryHigh < tp1 < tp2
 *   sell: stop > entryHigh >= entryLow > tp1 > tp2
 */
import type {
  Candle,
  IndicatorSnapshot,
  LevelZone,
  SignalSide,
  StrategyId,
  StructureSnapshot,
  TradeSetup,
} from "@/lib/types";

export interface SetupContext {
  side: SignalSide;
  strategyId: StrategyId;
  candles: Candle[];
  indicators: IndicatorSnapshot;
  levels: LevelZone[];
  structure: StructureSnapshot;
}

const MIN_RISK_PCT = 0.004;

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function riskOf(entry: number, stop: number): number {
  const risk = Math.abs(entry - stop);
  return Math.max(risk, entry * MIN_RISK_PCT);
}

function rewardRatio(entry: number, stop: number, target: number): number {
  const risk = riskOf(entry, stop);
  return Math.round((Math.abs(target - entry) / risk) * 100) / 100;
}

export function buildTradeSetup(ctx: SetupContext): TradeSetup {
  const { side, strategyId, candles, indicators, levels } = ctx;
  const price = candles[candles.length - 1].close;
  const atr = Math.max(indicators.atr14, price * 0.004);
  const recent = candles.slice(-10);
  const swingLow = Math.min(...recent.map((c) => c.low));
  const swingHigh = Math.max(...recent.map((c) => c.high));
  const supports = levels.filter((l) => l.kind === "support" && l.price < price);
  const resistances = levels.filter((l) => l.kind === "resistance" && l.price > price);
  const nearestSupport = supports.sort((a, b) => b.price - a.price)[0]?.price;
  const nearestResistance = resistances.sort((a, b) => a.price - b.price)[0]?.price;

  let entryLow: number;
  let entryHigh: number;
  let stop: number;
  let tp1: number;
  let tp2: number;
  let invalidation: string;

  if (side === "buy") {
    switch (strategyId) {
      case "trend-pullback": {
        const anchor = clamp(indicators.ema20, price * 0.965, price * 1.001);
        entryLow = anchor - atr * 0.22;
        entryHigh = Math.min(anchor + atr * 0.18, price * 1.002);
        const structuralStop = Math.min(swingLow, nearestSupport ?? swingLow);
        stop = Math.min(structuralStop - atr * 0.45, entryLow - atr * 0.8);
        if (Math.abs(entryLow - stop) > atr * 2.6) stop = entryLow - atr * 1.3;
        tp1 = Math.max(entryHigh + atr * 2, nearestResistance ?? 0);
        tp2 = Math.max(tp1 + atr * 1.6, indicators.high52w);
        invalidation = `Close below ${round(stop)} breaks the EMA structure and voids the continuation.`;
        break;
      }
      case "breakout-volume": {
        const base = Math.max(...candles.slice(-22, -1).map((c) => c.high));
        entryHigh = Math.max(base + atr * 0.15, price * 0.998);
        entryLow = Math.min(base, price);
        stop = Math.min(base - atr * 1.2, swingLow - atr * 0.2);
        const measuredMove = base + (base - Math.min(...candles.slice(-22, -1).map((c) => c.low)));
        tp1 = entryHigh + riskOf(entryHigh, stop) * 2;
        tp2 = Math.max(entryHigh + riskOf(entryHigh, stop) * 3.2, measuredMove);
        invalidation = `A close back inside the base below ${round(base)} is a failed breakout.`;
        break;
      }
      case "mean-reversion": {
        entryLow = Math.min(price - atr * 0.55, indicators.bollinger.lower + atr * 0.1);
        entryHigh = price + atr * 0.15;
        stop = Math.min(swingLow - atr * 0.7, entryLow - atr * 0.9);
        tp1 = Math.max(indicators.ema20, price + atr * 1.2);
        tp2 = Math.max(indicators.bollinger.upper, tp1 + atr * 1.4);
        invalidation = `New low below ${round(stop)} means the flush is not exhausted.`;
        break;
      }
      default: {
        entryLow = price - atr * 0.4;
        entryHigh = price + atr * 0.2;
        stop = Math.min(nearestSupport ?? swingLow, indicators.ema50) - atr * 0.75;
        tp1 = price + atr * 2.4;
        tp2 = Math.max(indicators.high52w, price + atr * 3.8);
        invalidation = `Relative strength fails if price closes below ${round(stop)}.`;
        break;
      }
    }
  } else {
    switch (strategyId) {
      case "trend-pullback": {
        const anchor = clamp(indicators.ema20, price * 0.999, price * 1.035);
        entryHigh = anchor + atr * 0.22;
        entryLow = Math.max(anchor - atr * 0.18, price * 0.998);
        const structuralStop = Math.max(swingHigh, nearestResistance ?? swingHigh);
        stop = Math.max(structuralStop + atr * 0.45, entryHigh + atr * 0.8);
        if (Math.abs(stop - entryHigh) > atr * 2.6) stop = entryHigh + atr * 1.3;
        tp1 = Math.min(entryLow - atr * 2, nearestSupport ?? entryLow);
        tp2 = Math.min(tp1 - atr * 1.6, price * 0.92);
        invalidation = `Close above ${round(stop)} reclaims the broken structure and voids the trim.`;
        break;
      }
      case "breakout-volume": {
        const base = Math.min(...candles.slice(-22, -1).map((c) => c.low));
        entryLow = Math.min(base - atr * 0.15, price * 1.002);
        entryHigh = Math.max(base, price);
        stop = Math.max(base + atr * 1.2, swingHigh + atr * 0.2);
        const measuredMove = base - (Math.max(...candles.slice(-22, -1).map((c) => c.high)) - base);
        tp1 = entryLow - riskOf(entryLow, stop) * 2;
        tp2 = Math.min(entryLow - riskOf(entryLow, stop) * 3.2, measuredMove);
        invalidation = `A close back above the range floor ${round(base)} is a failed breakdown.`;
        break;
      }
      case "mean-reversion": {
        entryHigh = Math.max(price + atr * 0.55, indicators.bollinger.upper - atr * 0.1);
        entryLow = price - atr * 0.15;
        stop = Math.max(swingHigh + atr * 0.7, entryHigh + atr * 0.9);
        tp1 = Math.min(indicators.ema20, price - atr * 1.2);
        tp2 = Math.min(indicators.bollinger.lower, tp1 - atr * 1.4);
        invalidation = `A new high above ${round(stop)} means the move is not exhausted.`;
        break;
      }
      default: {
        entryHigh = price + atr * 0.4;
        entryLow = price - atr * 0.2;
        stop = Math.max(nearestResistance ?? swingHigh, indicators.ema50) + atr * 0.75;
        tp1 = price - atr * 2.4;
        tp2 = Math.min(indicators.low52w, price - atr * 3.8);
        invalidation = `Relative weakness fails if price closes above ${round(stop)}.`;
        break;
      }
    }
  }

  // Final ordering guarantees (defensive, keeps the UI consistent).
  if (side === "buy") {
    stop = Math.min(stop, entryLow - price * MIN_RISK_PCT);
    entryLow = Math.min(entryLow, entryHigh);
    tp1 = Math.max(tp1, entryHigh + (entryHigh - stop) * 1.2);
    tp2 = Math.max(tp2, tp1 + (entryHigh - stop) * 0.8);
  } else {
    stop = Math.max(stop, entryHigh + price * MIN_RISK_PCT);
    entryLow = Math.min(entryLow, entryHigh);
    tp1 = Math.min(tp1, entryLow - (stop - entryLow) * 1.2);
    tp2 = Math.min(tp2, tp1 - (stop - entryLow) * 0.8);
  }

  const midEntry = (entryLow + entryHigh) / 2;
  const risk = riskOf(midEntry, stop);

  return {
    side,
    entryLow: round(Math.min(entryLow, entryHigh)),
    entryHigh: round(Math.max(entryLow, entryHigh)),
    stop: round(stop),
    tp1: round(tp1),
    tp2: round(tp2),
    riskReward: rewardRatio(midEntry, stop, tp1),
    riskRewardTp2: rewardRatio(midEntry, stop, tp2),
    stopDistancePct: Math.round((risk / midEntry) * 10000) / 100,
    invalidation,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
