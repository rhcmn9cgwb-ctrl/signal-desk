/**
 * Strategy rule-sets and composite signal scoring.
 *
 * Each of the four professional strategies is evaluated on both sides
 * (buy / sell). The result is transparent: every rule with its weight,
 * pass/fail state and a human-readable explanation is returned.
 */
import type {
  RuleCheck,
  SignalResult,
  SignalSide,
  StrategyEvaluation,
  StrategyId,
  StrategyWeightConfig,
} from "@/lib/types";
import {
  STRATEGY_COPY,
  closeLocation,
  f2,
  meanOf,
  pct,
  priorExtreme,
  scoreRules,
  setupLabel,
  triggerThreshold,
} from "@/engine/strategies/scoring";
import type { RuleDraft, StrategyContext } from "@/engine/strategies/scoring";

export type { StrategyContext } from "@/engine/strategies/scoring";

export const DEFAULT_WEIGHTS: StrategyWeightConfig = {
  "trend-pullback": 1,
  "breakout-volume": 1,
  "mean-reversion": 1,
  "relative-strength": 1,
};

export const MIN_SIGNAL_SCORE = 54;

function make(
  id: StrategyId,
  side: SignalSide,
  drafts: RuleDraft[],
  summary: string,
): StrategyEvaluation {
  const { score, rules } = scoreRules(drafts);
  return {
    id,
    name: STRATEGY_COPY[id].name,
    shortName: STRATEGY_COPY[id].shortName,
    side,
    score,
    triggered: score >= triggerThreshold(id),
    rules,
    summary,
  };
}

function trendPullback(ctx: StrategyContext, side: SignalSide): StrategyEvaluation {
  const { candles, price, indicators, structure } = ctx;
  const ema20 = indicators.ema20;
  const ema50 = indicators.ema50;
  const ema200 = indicators.ema200;
  const recentLows = candles.slice(-3).map((c) => c.low);
  const recentHighs = candles.slice(-3).map((c) => c.high);
  const rsiNow = indicators.rsi14;
  const rsiBefore = ctx.indicators.rsiPrev;
  const dryUp =
    meanOf(candles.slice(-3).map((c) => c.volume)) <
    meanOf(candles.slice(-20).map((c) => c.volume)) * 0.98;
  const distanceToEma20 = ((price - ema20) / ema20) * 100;

  if (side === "buy") {
    const stack = ema20 > ema50 && ema50 > ema200;
    const above = price > ema50;
    const pullback =
      (distanceToEma20 >= -2.2 && distanceToEma20 <= 4) ||
      recentLows.some((low) => low <= ema20 * 1.006);
    const structureHolds = structure.higherLows || structure.trend === "uptrend";
    const rsiHealthy = rsiNow >= 38 && rsiNow <= 66 && rsiNow >= rsiBefore - 3;
    const drafts: RuleDraft[] = [
      {
        id: "stack",
        label: "Bullish MA stack (20 > 50 > 200)",
        passed: stack,
        detail: `EMA20 ${f2(ema20)} · EMA50 ${f2(ema50)} · EMA200 ${f2(ema200)}`,
        weight: 22,
      },
      {
        id: "above-ema50",
        label: "Price above the 50-EMA",
        passed: above,
        detail: `Price ${f2(price)} vs EMA50 ${f2(ema50)}`,
        weight: 14,
      },
      {
        id: "pullback-zone",
        label: "Pullback into dynamic support",
        passed: pullback,
        detail: `${pct(distanceToEma20)} from EMA20 · 3-bar low ${f2(Math.min(...recentLows))}`,
        weight: 20,
      },
      {
        id: "structure",
        label: "Higher lows / uptrend intact",
        passed: structureHolds,
        detail: structure.label,
        weight: 14,
      },
      {
        id: "rsi-reset",
        label: "RSI reset but not broken (38-66)",
        passed: rsiHealthy,
        detail: `RSI ${rsiNow.toFixed(1)} (prior ${rsiBefore.toFixed(1)})`,
        weight: 16,
      },
      {
        id: "volume-dry",
        label: "Volume dry-up on the pullback",
        passed: dryUp,
        detail: `3-bar volume vs 20-bar average`,
        weight: 14,
      },
    ];
    return make(
      "trend-pullback",
      side,
      drafts,
      stack && pullback
        ? "Trend intact, price reset into the 20-EMA with lower volume."
        : "Trend structure not aligned for a continuation entry.",
    );
  }

  const stack = ema20 < ema50 && ema50 < ema200;
  const below = price < ema50;
  const bounce = (distanceToEma20 <= 2.2 && distanceToEma20 >= -4) ||
    recentHighs.some((high) => high >= ema20 * 0.994);
  const structureBreaks = structure.lowerHighs || structure.trend === "downtrend";
  const rsiWeak = rsiNow <= 62 && rsiNow >= 34 && rsiNow <= rsiBefore + 3;
  const drafts: RuleDraft[] = [
    {
      id: "stack",
      label: "Bearish MA stack (20 < 50 < 200)",
      passed: stack,
      detail: `EMA20 ${f2(ema20)} · EMA50 ${f2(ema50)} · EMA200 ${f2(ema200)}`,
      weight: 22,
    },
    {
      id: "below-ema50",
      label: "Price below the 50-EMA",
      passed: below,
      detail: `Price ${f2(price)} vs EMA50 ${f2(ema50)}`,
      weight: 14,
    },
    {
      id: "bounce-zone",
      label: "Bounce into dynamic resistance",
      passed: bounce,
      detail: `${pct(distanceToEma20)} from EMA20 · 3-bar high ${f2(Math.max(...recentHighs))}`,
      weight: 20,
    },
    {
      id: "structure",
      label: "Lower highs / downtrend intact",
      passed: structureBreaks,
      detail: structure.label,
      weight: 14,
    },
    {
      id: "rsi-fade",
      label: "RSI weak and rolling over",
      passed: rsiWeak,
      detail: `RSI ${rsiNow.toFixed(1)} (prior ${rsiBefore.toFixed(1)})`,
      weight: 16,
    },
    {
      id: "volume-dry",
      label: "Volume dry-up on the bounce",
      passed: dryUp,
      detail: `3-bar volume vs 20-bar average`,
      weight: 14,
    },
  ];
  return make(
    "trend-pullback",
    side,
    drafts,
    stack && bounce
      ? "Downtrend intact, price bouncing into the 20-EMA on weak volume."
      : "Trend structure not aligned for a short or trim.",
  );
}

function breakoutVolume(ctx: StrategyContext, side: SignalSide): StrategyEvaluation {
  const { candles, price, indicators } = ctx;
  const bar = candles[candles.length - 1];
  const priors = candles.slice(-22, -1);
  const priorHigh = priorExtreme(candles, 20, "high");
  const priorLow = priorExtreme(candles, 20, "low");
  const compression = (Math.max(...priors.map((c) => c.high)) - Math.min(...priors.map((c) => c.low))) < indicators.atr14 * 3.4;
  const location = closeLocation(bar);
  const volumeConfirmed = indicators.rvol >= 1.45;
  const expansion = bar.volume > indicators.avgVolume20 * 1.3;
  const notExtended = Math.abs(price / indicators.ema20 - 1) < 0.1;

  if (side === "buy") {
    const drafts: RuleDraft[] = [
      {
        id: "breakout",
        label: "Close above 20-bar resistance",
        passed: price > priorHigh,
        detail: `Close ${f2(price)} vs resistance ${f2(priorHigh)}`,
        weight: 26,
      },
      {
        id: "rvol",
        label: "Relative volume >= 1.45x",
        passed: volumeConfirmed,
        detail: `RVOL ${indicators.rvol.toFixed(2)}x`,
        weight: 20,
      },
      {
        id: "compression",
        label: "Base compression before the break",
        passed: compression,
        detail: "20-bar range tight versus ATR",
        weight: 14,
      },
      {
        id: "close-strength",
        label: "Close in the top 40% of the bar",
        passed: location >= 0.6,
        detail: `Close location ${(location * 100).toFixed(0)}%`,
        weight: 10,
      },
      {
        id: "volume-expansion",
        label: "Volume above 20-bar average",
        passed: expansion,
        detail: `Bar volume / 20-bar avg ${(bar.volume / Math.max(1, indicators.avgVolume20)).toFixed(2)}x`,
        weight: 12,
      },
      {
        id: "trend-filter",
        label: "Price above the 50-EMA",
        passed: price > indicators.ema50,
        detail: `Price ${f2(price)} vs EMA50 ${f2(indicators.ema50)}`,
        weight: 10,
      },
      {
        id: "not-extended",
        label: "Not overextended (<10% above EMA20)",
        passed: notExtended,
        detail: `Distance to EMA20 ${pct((price / indicators.ema20 - 1) * 100)}`,
        weight: 8,
      },
    ];
    return make(
      "breakout-volume",
      side,
      drafts,
      price > priorHigh && volumeConfirmed
        ? `Breakout through ${f2(priorHigh)} on ${indicators.rvol.toFixed(1)}x relative volume.`
        : "No volume-confirmed breakout yet.",
    );
  }

  const drafts: RuleDraft[] = [
    {
      id: "breakdown",
      label: "Close below 20-bar support",
      passed: price < priorLow,
      detail: `Close ${f2(price)} vs support ${f2(priorLow)}`,
      weight: 26,
    },
    {
      id: "rvol",
      label: "Relative volume >= 1.45x",
      passed: volumeConfirmed,
      detail: `RVOL ${indicators.rvol.toFixed(2)}x`,
      weight: 20,
    },
    {
      id: "compression",
      label: "Range compression before the break",
      passed: compression,
      detail: "20-bar range tight versus ATR",
      weight: 14,
    },
    {
      id: "close-weakness",
      label: "Close in the bottom 40% of the bar",
      passed: location <= 0.4,
      detail: `Close location ${(location * 100).toFixed(0)}%`,
      weight: 10,
    },
    {
      id: "volume-expansion",
      label: "Volume above 20-bar average",
      passed: expansion,
      detail: `Bar volume / 20-bar avg ${(bar.volume / Math.max(1, indicators.avgVolume20)).toFixed(2)}x`,
      weight: 12,
    },
    {
      id: "trend-filter",
      label: "Price below the 50-EMA",
      passed: price < indicators.ema50,
      detail: `Price ${f2(price)} vs EMA50 ${f2(indicators.ema50)}`,
      weight: 10,
    },
    {
      id: "not-extended",
      label: "Not overextended (<10% below EMA20)",
      passed: notExtended,
      detail: `Distance to EMA20 ${pct((price / indicators.ema20 - 1) * 100)}`,
      weight: 8,
    },
  ];
  return make(
    "breakout-volume",
    side,
    drafts,
    price < priorLow && volumeConfirmed
      ? `Breakdown through ${f2(priorLow)} on ${indicators.rvol.toFixed(1)}x relative volume.`
      : "No volume-confirmed breakdown yet.",
  );
}

function meanReversion(ctx: StrategyContext, side: SignalSide): StrategyEvaluation {
  const { candles, price, indicators } = ctx;
  const bar = candles[candles.length - 1];
  const prev = candles[candles.length - 2];
  const bb = indicators.bollinger;
  const rsiNow = indicators.rsi14;
  const rsi3 = ctx.indicators.rsiPrev;
  const touchedLower = candles.slice(-6).some((c) => c.low <= bb.lower * 1.004) || price <= bb.lower;
  const touchedUpper = candles.slice(-6).some((c) => c.high >= bb.upper * 0.996) || price >= bb.upper;

  if (side === "buy") {
    const reversal = bar.close > bar.open && (bar.close > prev.high || bar.low < prev.low);
    const drafts: RuleDraft[] = [
      {
        id: "oversold",
        label: "RSI stretched below 34",
        passed: indicators.rsiMinLast10 <= 34,
        detail: `10-bar RSI low ${indicators.rsiMinLast10.toFixed(1)}`,
        weight: 22,
      },
      {
        id: "lower-band",
        label: "Price tagged the lower Bollinger Band",
        passed: touchedLower,
        detail: `Lower band ${f2(bb.lower)} · %B ${bb.percentB.toFixed(0)}%`,
        weight: 18,
      },
      {
        id: "rsi-turn",
        label: "RSI turning up (reversal trigger)",
        passed: rsiNow >= rsi3 + 1,
        detail: `RSI ${rsiNow.toFixed(1)} vs ${rsi3.toFixed(1)}`,
        weight: 18,
      },
      {
        id: "reversal-candle",
        label: "Bullish reversal candle",
        passed: reversal,
        detail: "Close above the prior bar high with a swept low",
        weight: 14,
      },
      {
        id: "trend-context",
        label: "Long-term trend context intact",
        passed: price > indicators.ema200 * 0.9,
        detail: `Price ${f2(price)} vs EMA200 ${f2(indicators.ema200)}`,
        weight: 12,
      },
      {
        id: "volatility",
        label: "Elevated volatility (ATR > 2%)",
        passed: indicators.atrPct > 2,
        detail: `ATR ${indicators.atrPct.toFixed(2)}% of price`,
        weight: 8,
      },
      {
        id: "not-crashing",
        label: "No fresh 20-bar low on the latest bar",
        passed: bar.low >= Math.min(...candles.slice(-21, -1).map((c) => c.low)),
        detail: "Latest low holds above the prior 20-bar floor",
        weight: 8,
      },
    ];
    return make(
      "mean-reversion",
      side,
      drafts,
      indicators.rsiMinLast10 <= 34 && rsiNow > rsi3
        ? "Oversold flush is losing momentum - first reversal trigger fired."
        : "No exhausted downside condition.",
    );
  }

  const reversal = bar.close < bar.open && (bar.close < prev.low || bar.high > prev.high);
  const drafts: RuleDraft[] = [
    {
      id: "overbought",
      label: "RSI stretched above 72",
      passed: indicators.rsiMaxLast10 >= 72,
      detail: `10-bar RSI high ${indicators.rsiMaxLast10.toFixed(1)}`,
      weight: 22,
    },
    {
      id: "upper-band",
      label: "Price tagged the upper Bollinger Band",
      passed: touchedUpper,
      detail: `Upper band ${f2(bb.upper)} · %B ${bb.percentB.toFixed(0)}%`,
      weight: 18,
    },
    {
      id: "rsi-turn",
      label: "RSI rolling over (fade trigger)",
      passed: rsiNow <= rsi3 - 1,
      detail: `RSI ${rsiNow.toFixed(1)} vs ${rsi3.toFixed(1)}`,
      weight: 18,
    },
    {
      id: "reversal-candle",
      label: "Bearish reversal candle",
      passed: reversal,
      detail: "Close below the prior bar low with a swept high",
      weight: 14,
    },
    {
      id: "extension",
      label: "Price extended > 5% above EMA20",
      passed: price > indicators.ema20 * 1.05,
      detail: `Distance to EMA20 ${pct((price / indicators.ema20 - 1) * 100)}`,
      weight: 12,
    },
    {
      id: "volatility",
      label: "Elevated volatility (ATR > 2%)",
      passed: indicators.atrPct > 2,
      detail: `ATR ${indicators.atrPct.toFixed(2)}% of price`,
      weight: 8,
    },
    {
      id: "not-melting-up",
      label: "No fresh 20-bar high on the latest bar",
      passed: bar.high <= Math.max(...candles.slice(-21, -1).map((c) => c.high)),
      detail: "Latest high fails to extend the prior 20-bar ceiling",
      weight: 8,
    },
  ];
  return make(
    "mean-reversion",
    side,
    drafts,
    indicators.rsiMaxLast10 >= 72 && rsiNow < rsi3
      ? "Overbought extension is fading - exhaustion trigger fired."
      : "No exhausted upside condition.",
  );
}

function relativeStrength(ctx: StrategyContext, side: SignalSide): StrategyEvaluation {
  const { price, indicators, relativeStrength: rs, catalyst } = ctx;
  const nearHigh = indicators.pctFrom52wHigh >= -6;
  const nearLow = indicators.pctFrom52wHigh <= -18;

  if (side === "buy") {
    const drafts: RuleDraft[] = [
      {
        id: "rs-spread",
        label: `20-bar outperformance vs ${rs.benchmarkSymbol} > 2.5%`,
        passed: rs.spread > 2.5,
        detail: `Stock ${pct(rs.symbolReturn20)} vs ${rs.benchmarkSymbol} ${pct(rs.benchmarkReturn20)}`,
        weight: 28,
      },
      {
        id: "near-high",
        label: "Within 6% of the range high",
        passed: nearHigh,
        detail: `${pct(indicators.pctFrom52wHigh)} from the range high`,
        weight: 18,
      },
      {
        id: "momentum-5d",
        label: "Positive 5-bar momentum",
        passed: indicators.return5 > 0,
        detail: `5-bar return ${pct(indicators.return5)}`,
        weight: 14,
      },
      {
        id: "catalyst",
        label: "Positive news / catalyst tone",
        passed: catalyst.sentiment > 8 && catalyst.headlineCount > 0,
        detail: `Sentiment ${catalyst.sentiment.toFixed(0)} over ${catalyst.headlineCount} headlines`,
        weight: 14,
      },
      {
        id: "above-ema50",
        label: "Price above the 50-EMA",
        passed: price > indicators.ema50,
        detail: `Price ${f2(price)} vs EMA50 ${f2(indicators.ema50)}`,
        weight: 16,
      },
      {
        id: "short-rs",
        label: "Short-term relative strength positive",
        passed: rs.spread5 > 0,
        detail: `5-bar spread ${pct(rs.spread5)} vs ${rs.benchmarkSymbol}`,
        weight: 10,
      },
    ];
    return make(
      "relative-strength",
      side,
      drafts,
      rs.spread > 2.5
        ? `Outperforming ${rs.benchmarkSymbol} by ${rs.spread.toFixed(1)} pts over 20 bars.`
        : "No clear leadership versus the benchmark.",
    );
  }

  const drafts: RuleDraft[] = [
    {
      id: "rs-spread",
      label: `20-bar underperformance vs ${rs.benchmarkSymbol} > 2.5%`,
      passed: rs.spread < -2.5,
      detail: `Stock ${pct(rs.symbolReturn20)} vs ${rs.benchmarkSymbol} ${pct(rs.benchmarkReturn20)}`,
      weight: 28,
    },
    {
      id: "near-low",
      label: "Deep in the lower part of the range",
      passed: nearLow,
      detail: `${pct(indicators.pctFrom52wHigh)} from the range high`,
      weight: 18,
    },
    {
      id: "momentum-5d",
      label: "Negative 5-bar momentum",
      passed: indicators.return5 < 0,
      detail: `5-bar return ${pct(indicators.return5)}`,
      weight: 14,
    },
    {
      id: "catalyst",
      label: "Negative news / catalyst tone",
      passed: catalyst.sentiment < -8 && catalyst.headlineCount > 0,
      detail: `Sentiment ${catalyst.sentiment.toFixed(0)} over ${catalyst.headlineCount} headlines`,
      weight: 14,
    },
    {
      id: "below-ema50",
      label: "Price below the 50-EMA",
      passed: price < indicators.ema50,
      detail: `Price ${f2(price)} vs EMA50 ${f2(indicators.ema50)}`,
      weight: 16,
    },
    {
      id: "short-rs",
      label: "Short-term relative weakness",
      passed: rs.spread5 < 0,
      detail: `5-bar spread ${pct(rs.spread5)} vs ${rs.benchmarkSymbol}`,
      weight: 10,
    },
  ];
  return make(
    "relative-strength",
    side,
    drafts,
    rs.spread < -2.5
      ? `Lagging ${rs.benchmarkSymbol} by ${Math.abs(rs.spread).toFixed(1)} pts over 20 bars.`
      : "No clear relative weakness versus the benchmark.",
  );
}

const STRATEGY_FNS: Record<
  StrategyId,
  (ctx: StrategyContext, side: SignalSide) => StrategyEvaluation
> = {
  "trend-pullback": trendPullback,
  "breakout-volume": breakoutVolume,
  "mean-reversion": meanReversion,
  "relative-strength": relativeStrength,
};

const STRATEGY_IDS: StrategyId[] = [
  "trend-pullback",
  "breakout-volume",
  "mean-reversion",
  "relative-strength",
];

export interface PickedSignal {
  side: SignalSide;
  score: number;
  activeStrategyId: StrategyId;
  setupLabel: string;
  strategies: StrategyEvaluation[];
  thesis: string[];
  risks: string[];
  confluence: number;
}

/** Evaluate all strategies on both sides and pick the dominant signal. */
export function pickSignal(
  ctx: StrategyContext,
  weights: StrategyWeightConfig = DEFAULT_WEIGHTS,
): PickedSignal | null {
  const strategies: StrategyEvaluation[] = [];
  for (const id of STRATEGY_IDS) {
    for (const side of ["buy", "sell"] as SignalSide[]) {
      const evaluated = STRATEGY_FNS[id](ctx, side);
      const weight = Math.max(0, Math.min(2, weights[id] ?? 1));
      const weightedScore = Math.round(Math.min(100, evaluated.score * weight));
      strategies.push({ ...evaluated, score: weightedScore });
    }
  }

  const sideStats = (side: SignalSide) => {
    const list = strategies
      .filter((s) => s.side === side)
      .sort((a, b) => b.score - a.score);
    const best = list[0];
    const triggeredOthers = list.filter((s) => s !== best && s.triggered);
    const patternSupport = ctx.patterns.filter(
      (p) => p.side === side && p.confidence >= 0.55,
    );
    const patternBonus = Math.min(6, patternSupport.length * 2);
    const confluence = triggeredOthers.length;
    const raw = best
      ? best.score + Math.min(confluence * 7, 14) + patternBonus
      : 0;
    return { best, list, confluence, raw, patternSupport };
  };

  const buy = sideStats("buy");
  const sell = sideStats("sell");
  const bestBuy = buy.best;
  const bestSell = sell.best;
  if (!bestBuy || !bestSell) return null;

  const buyScore = Math.min(100, buy.raw);
  const sellScore = Math.min(100, sell.raw);
  const side: SignalSide = buyScore >= sellScore ? "buy" : "sell";
  const winner = side === "buy" ? buy : sell;
  const opponent = side === "buy" ? sell : buy;
  const active = winner.best!;

  let score = winner.raw;
  if (opponent.raw >= winner.raw - 4) score -= 8;
  if (!active.triggered) score -= 6;
  score = Math.max(0, Math.min(100, Math.round(score)));

  const thesis: string[] = [];
  for (const rule of active.rules.filter((r) => r.passed).slice(0, 3)) {
    thesis.push(`${rule.label} — ${rule.detail}`);
  }
  for (const pattern of winner.patternSupport.slice(0, 2)) {
    thesis.push(`${pattern.label} — ${pattern.detail}`);
  }
  if (ctx.catalyst.headlineCount > 0 && ctx.catalyst.topHeadline) {
    thesis.push(
      `Catalyst tone ${ctx.catalyst.sentiment >= 0 ? "+" : ""}${ctx.catalyst.sentiment.toFixed(0)} — ${ctx.catalyst.topHeadline}`,
    );
  }

  const risks: string[] = active.rules
    .filter((r) => !r.passed)
    .slice(0, 2)
    .map((r) => `Not confirmed: ${r.label.toLowerCase()}`);
  for (const pattern of ctx.patterns.filter((p) => p.side !== side && p.side !== "neutral").slice(0, 2)) {
    risks.push(`${pattern.label} (${pattern.side === "buy" ? "bullish" : "bearish"} counter-signal)`);
  }
  if (risks.length === 0) {
    risks.push(
      `Signal is invalidation-based: a close through ${f2(
        side === "buy" ? ctx.price * 0.97 : ctx.price * 1.03,
      )} flips the setup.`,
    );
  }

  return {
    side,
    score,
    activeStrategyId: active.id,
    setupLabel: setupLabel(active.id, side),
    strategies: winner.list,
    thesis,
    risks,
    confluence: winner.confluence,
  };
}

export function strategyRulesFor(
  result: SignalResult,
  id: StrategyId,
): RuleCheck[] {
  return result.strategies.find((s) => s.id === id)?.rules ?? [];
}
