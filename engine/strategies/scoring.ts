import type {
  Candle,
  Catalyst,
  IndicatorSnapshot,
  LevelZone,
  PatternHit,
  RuleCheck,
  SignalSide,
  StrategyId,
  StructureSnapshot,
  Interval,
} from "@/lib/types";

export interface StrategyContext {
  candles: Candle[];
  price: number;
  indicators: IndicatorSnapshot;
  structure: StructureSnapshot;
  patterns: PatternHit[];
  levels: LevelZone[];
  relativeStrength: {
    symbolReturn20: number;
    benchmarkReturn20: number;
    spread: number;
    symbolReturn5: number;
    benchmarkReturn5: number;
    spread5: number;
    benchmarkSymbol: string;
  };
  catalyst: Catalyst;
  interval: Interval;
}

export interface ScoreDraft {
  score: number;
  rules: RuleCheck[];
}

export interface RuleDraft {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
  weight: number;
}

/** Turn weighted rule checks into a 0-100 score (weights sum to 100). */
export function scoreRules(drafts: RuleDraft[]): ScoreDraft {
  const score = drafts.reduce((sum, rule) => sum + (rule.passed ? rule.weight : 0), 0);
  return {
    score: Math.max(0, Math.min(100, Math.round(score))),
    rules: drafts.map(({ id, label, passed, detail }) => ({ id, label, passed, detail })),
  };
}

export function f2(value: number): string {
  return value.toFixed(2);
}

export function pct(value: number, digits = 2): string {
  return `${value > 0 ? "+" : ""}${value.toFixed(digits)}%`;
}

export function meanOf(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

export function priorExtreme(candles: Candle[], lookback: number, kind: "high" | "low"): number {
  const window = candles.slice(-(lookback + 1), -1);
  if (window.length === 0) return candles[candles.length - 1].close;
  return kind === "high"
    ? Math.max(...window.map((c) => c.high))
    : Math.min(...window.map((c) => c.low));
}

export function closeLocation(candle: Candle): number {
  const range = candle.high - candle.low;
  if (range <= 0) return 0.5;
  return (candle.close - candle.low) / range;
}

export function triggerThreshold(id: StrategyId): number {
  return id === "mean-reversion" ? 58 : 62;
}

export function setupLabel(id: StrategyId, side: SignalSide): string {
  switch (id) {
    case "trend-pullback":
      return side === "buy" ? "Trend pullback" : "Structure break";
    case "breakout-volume":
      return side === "buy" ? "Breakout + volume" : "Breakdown + volume";
    case "mean-reversion":
      return side === "buy" ? "Oversold reversal" : "Exhaustion / fade";
    default:
      return side === "buy" ? "RS momentum" : "RS weakness";
  }
}

export const STRATEGY_COPY: Record<StrategyId, { name: string; shortName: string; blurb: string }> = {
  "trend-pullback": {
    name: "Trend-Pullback & Structure Continuation",
    shortName: "Trend pullback",
    blurb: "Buy the pullback into dynamic support while higher lows hold; exit on structure loss.",
  },
  "breakout-volume": {
    name: "Breakout + Volume Expansion",
    shortName: "Breakout",
    blurb: "Range breakout or breakdown confirmed by above-average volume.",
  },
  "mean-reversion": {
    name: "Mean Reversion / Exhaustion",
    shortName: "Mean reversion",
    blurb: "Fade overextended moves at statistical extremes with a reversal trigger.",
  },
  "relative-strength": {
    name: "Relative Strength / Catalyst Momentum",
    shortName: "RS + catalyst",
    blurb: "Strength versus the S&P 500 plus news and earnings impulses.",
  },
};
