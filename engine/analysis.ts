/**
 * Analysis orchestrator: candles -> indicators -> patterns -> strategies -> trade setup.
 * Pure function of its inputs, so the same code runs in the API and in tests.
 */
import type {
  AnalysisInput,
  Candle,
  IndicatorSnapshot,
  Quote,
  SignalResult,
  SignalSide,
  StrategyWeightConfig,
} from "@/lib/types";
import { fundamentalAdjustment } from "@/lib/fundamentals";
import { macroAdjustment } from "@/lib/macro";
import { buildIndicatorSnapshot, buildRsiSeries } from "@/engine/technicalAnalysis/snapshot";
import { detectLevels, detectPatterns, detectStructure } from "@/engine/technicalAnalysis/patterns";
import { buildTradeSetup } from "@/engine/technicalAnalysis/tradeSetup";
import { MIN_SIGNAL_SCORE, DEFAULT_WEIGHTS, pickSignal } from "@/engine/strategies";
import type { StrategyContext } from "@/engine/strategies";
import { pctChange } from "@/engine/technicalAnalysis/indicators";

export interface AnalyzeOptions {
  weights?: StrategyWeightConfig;
  minScore?: number;
}

function buildQuote(symbol: string, candles: Candle[]): Quote {
  const last = candles[candles.length - 1];
  const prev = candles[candles.length - 2] ?? last;
  const price = last.close;
  const previousClose = prev.close;
  return {
    symbol,
    price,
    previousClose,
    change: price - previousClose,
    changePct: previousClose ? ((price - previousClose) / previousClose) * 100 : 0,
    volume: last.volume,
    ts: last.time * 1000,
  };
}

export function analyzeSymbol(input: AnalysisInput, options: AnalyzeOptions = {}): SignalResult | null {
  const { symbol, meta, candles, benchmarkCandles, interval, catalyst } = input;
  if (candles.length < 80) return null;

  const indicators: IndicatorSnapshot = buildIndicatorSnapshot(candles, interval);
  const rsiSeries = buildRsiSeries(candles);
  const patterns = detectPatterns({ candles, rsiSeries });
  const structure = detectStructure(candles);
  const levels = detectLevels(candles);
  const price = candles[candles.length - 1].close;

  const benchCloses = benchmarkCandles.map((c) => c.close);
  const benchLast = benchCloses[benchCloses.length - 1] ?? 0;
  const bench20 = benchCloses[benchCloses.length - 21] ?? benchLast;
  const bench5 = benchCloses[benchCloses.length - 6] ?? benchLast;
  const benchmarkReturn20 = pctChange(bench20, benchLast);
  const benchmarkReturn5 = pctChange(bench5, benchLast);

  const context: StrategyContext = {
    candles,
    price,
    indicators,
    structure,
    patterns,
    levels,
    relativeStrength: {
      symbolReturn20: pctChange(candles[candles.length - 21]?.close ?? price, price),
      benchmarkReturn20,
      spread: pctChange(candles[candles.length - 21]?.close ?? price, price) - benchmarkReturn20,
      symbolReturn5: pctChange(candles[candles.length - 6]?.close ?? price, price),
      benchmarkReturn5,
      spread5: pctChange(candles[candles.length - 6]?.close ?? price, price) - benchmarkReturn5,
      benchmarkSymbol: "SPY",
    },
    catalyst: catalyst ?? { sentiment: 0, headlineCount: 0 },
    interval,
  };

  const picked = pickSignal(context, options.weights ?? DEFAULT_WEIGHTS);
  if (!picked) return null;
  const minScore = options.minScore ?? MIN_SIGNAL_SCORE;
  if (picked.score < minScore) return null;

  // Fundamentals nudge the conviction of the chosen side, technicals stay primary.
  const fundamentals = input.fundamentals ?? null;
  const fundamentalShift = fundamentals
    ? picked.side === "buy"
      ? fundamentalAdjustment(fundamentals.score)
      : -fundamentalAdjustment(fundamentals.score)
    : 0;
  const macro = input.macro ?? null;
  const macroShift = macro
    ? picked.side === "buy"
      ? macroAdjustment(macro.score)
      : -macroAdjustment(macro.score)
    : 0;
  const score = Math.max(0, Math.min(100, picked.score + fundamentalShift + macroShift));
  const thesis = [...picked.thesis];
  const risks = [...picked.risks];
  if (fundamentals && fundamentalShift !== 0) {
    const line = `Fundamentals (${fundamentals.source}, ${fundamentals.asOf ?? "latest quarter"}): ${fundamentals.headline} — ${fundamentalShift > 0 ? "supports" : "works against"} this ${picked.side} setup.`;
    if (fundamentalShift > 0) thesis.push(line);
    else risks.push(line);
  } else if (fundamentals && fundamentals.source === "reference") {
    risks.push("No live SEC fundamentals for this ticker: the score uses price data only.");
  }
  if (macro && macro.available && macroShift !== 0) {
    const parts = [
      macro.yield10y !== null ? `10Y ${macro.yield10y.toFixed(2)}%` : null,
      macro.inflationYoY !== null ? `CPI ${macro.inflationYoY.toFixed(1)}% YoY` : null,
      macro.vix !== null ? `VIX ${macro.vix.toFixed(1)}` : null,
      `regime ${macro.regime}`,
    ].filter(Boolean);
    const line = `Macro backdrop (${parts.join(" · ")}): ${macroShift > 0 ? "supports" : "weighs on"} this ${picked.side} setup.`;
    if (macroShift > 0) thesis.push(line);
    else risks.push(line);
  }

  const tradeSetup = buildTradeSetup({
    side: picked.side,
    strategyId: picked.activeStrategyId,
    candles,
    indicators,
    levels,
    structure,
  });

  const quote = buildQuote(symbol, candles);

  const side: SignalSide = picked.side;

  return {
    symbol,
    name: meta.name,
    sector: meta.sector,
    exchange: meta.exchange,
    interval,
    quote,
    side,
    score,
    technicalScore: picked.score,
    fundamentalScore: fundamentals?.source === "SEC EDGAR" ? fundamentals.score : null,
    macroAdjustment: macroShift,
    macroScore: macro?.available ? macro.score : null,
    setupType: picked.activeStrategyId,
    setupLabel: picked.setupLabel,
    activeStrategyId: picked.activeStrategyId,
    strategies: picked.strategies,
    indicators,
    patterns,
    levels,
    structure,
    tradeSetup,
    thesis,
    risks,
    relativeStrength: context.relativeStrength,
    generatedAt: Date.now(),
  };
}

/** Convenience helper for tests and the API: OHLC closes only. */
export function closesOf(candles: Candle[]): number[] {
  return candles.map((c) => c.close);
}
