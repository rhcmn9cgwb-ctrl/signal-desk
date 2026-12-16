/**
 * Shared domain types for the Signal Desk app.
 * Pure types only - safe to import from client and server code.
 */
import type { Fundamentals } from "@/lib/fundamentals";


export type Interval = "15m" | "1h" | "4h" | "1D" | "1W";

export const INTERVALS: Interval[] = ["15m", "1h", "4h", "1D", "1W"];

export const INTERVAL_SECONDS: Record<Interval, number> = {
  "15m": 15 * 60,
  "1h": 60 * 60,
  "4h": 4 * 60 * 60,
  "1D": 24 * 60 * 60,
  "1W": 7 * 24 * 60 * 60,
};

export type SignalSide = "buy" | "sell";

export type StrategyId =
  | "trend-pullback"
  | "breakout-volume"
  | "mean-reversion"
  | "relative-strength";

export interface Candle {
  /** UTC seconds */
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface Quote {
  symbol: string;
  price: number;
  previousClose: number;
  change: number;
  changePct: number;
  volume: number;
  ts: number;
}

export interface MacdSnapshot {
  macd: number;
  signal: number;
  histogram: number;
  histogramPrev: number;
}

export interface BollingerSnapshot {
  upper: number;
  middle: number;
  lower: number;
  bandwidth: number;
  percentB: number;
}

export interface IndicatorSnapshot {
  ema20: number;
  ema50: number;
  ema200: number;
  sma20: number;
  sma50: number;
  sma200: number;
  rsi14: number;
  rsiPrev: number;
  rsiMinLast10: number;
  rsiMaxLast10: number;
  macd: MacdSnapshot;
  atr14: number;
  atrPct: number;
  bollinger: BollingerSnapshot;
  vwap: number | null;
  rvol: number;
  avgVolume20: number;
  /** Percent change of the last 20 bars */
  return20: number;
  /** Percent change of the last 5 bars */
  return5: number;
  high52w: number;
  low52w: number;
  pctFrom52wHigh: number;
  atrSeries: number[];
}

export interface PatternHit {
  id: string;
  label: string;
  side: SignalSide | "neutral";
  /** 0..1 */
  confidence: number;
  detail: string;
}

export interface RuleCheck {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface StrategyEvaluation {
  id: StrategyId;
  name: string;
  shortName: string;
  side: SignalSide;
  /** 0..100 */
  score: number;
  triggered: boolean;
  rules: RuleCheck[];
  summary: string;
}

export interface LevelZone {
  kind: "support" | "resistance";
  price: number;
  strength: number;
  touches: number;
}

export interface TradeSetup {
  side: SignalSide;
  entryLow: number;
  entryHigh: number;
  stop: number;
  tp1: number;
  tp2: number;
  /** Reward / risk for TP1 */
  riskReward: number;
  riskRewardTp2: number;
  stopDistancePct: number;
  invalidation: string;
}

export interface StructureSnapshot {
  trend: "uptrend" | "downtrend" | "range";
  label: string;
  higherHighs: boolean;
  higherLows: boolean;
  lowerHighs: boolean;
  lowerLows: boolean;
  swingHigh: number;
  swingLow: number;
}

export interface Catalyst {
  /** -100..100 aggregated sentiment score */
  sentiment: number;
  headlineCount: number;
  topHeadline?: string;
}

export interface MacroSnapshot {
  available: boolean;
  asOf: string | null;
  yield10y: number | null;
  yield10yChange1m: number | null;
  inflationYoY: number | null;
  inflationPreviousYoY: number | null;
  inflationAsOf: string | null;
  vix: number | null;
  vixChange20d: number | null;
  /** -100..100; positive supports risk assets */
  score: number;
  regime: "risk-on" | "neutral" | "risk-off";
  source: string;
}

export interface AnalysisInput {
  symbol: string;
  meta: SymbolMeta;
  candles: Candle[];
  benchmarkCandles: Candle[];
  interval: Interval;
  catalyst?: Catalyst;
  fundamentals?: Fundamentals | null;
  macro?: MacroSnapshot | null;
}

export interface SignalResult {
  symbol: string;
  name: string;
  sector: string;
  exchange: string;
  interval: Interval;
  quote: Quote;
  side: SignalSide;
  /** 0..100, technical score plus the small fundamental nudge */
  score: number;
  /** Score before the fundamental adjustment */
  technicalScore: number;
  /** -100..100 from SEC EDGAR, null when no live fundamentals exist */
  fundamentalScore: number | null;
  /** -3..3 points from the macro backdrop */
  macroAdjustment: number;
  /** -100..100 macro score, null when no macro series loaded */
  macroScore: number | null;
  setupType: string;
  setupLabel: string;
  activeStrategyId: StrategyId;
  strategies: StrategyEvaluation[];
  indicators: IndicatorSnapshot;
  patterns: PatternHit[];
  levels: LevelZone[];
  structure: StructureSnapshot;
  tradeSetup: TradeSetup;
  thesis: string[];
  risks: string[];
  relativeStrength: {
    symbolReturn20: number;
    benchmarkReturn20: number;
    spread: number;
    benchmarkSymbol: string;
  };
  generatedAt: number;
}

export interface SymbolMeta {
  symbol: string;
  name: string;
  sector: string;
  exchange: "NYSE" | "NASDAQ";
  /** Demo-mode reference price */
  basePrice: number;
  demoProfile: DemoProfile;
  /** Short company line used in the detail header */
  description: string;
}

export type DemoProfile =
  | "breakout"
  | "pullback"
  | "uptrend"
  | "downtrend"
  | "distribution"
  | "breakdown"
  | "oversold"
  | "overbought"
  | "range";

export interface IndexQuote {
  symbol: string;
  name: string;
  price: number;
  changePct: number;
  change: number;
}

export interface MarketStatus {
  open: boolean;
  label: string;
  session: "pre-market" | "regular" | "after-hours" | "closed";
  nextEvent: string;
  asOf: number;
}

export type ProviderMode = "live" | "demo" | "demo-fallback";

export interface ProviderInfo {
  id: string;
  label: string;
  mode: ProviderMode;
  live: boolean;
  note: string;
  /** Vendor or feed shown in the UI. */
  source: string;
  /** Freshness of the active feed, e.g. "Real-time (IEX venue)". */
  delay: string;
  /** Plan limits and licensing caveats. */
  coverage: string;
  /** Server cache seconds for the active feed. */
  cacheTtlSeconds: number;
  /** Recommended minimum browser poll interval in ms, derived from the plan limits. */
  pollMs: number;
}

export interface WatchlistResponse {
  interval: Interval;
  generatedAt: number;
  provider: ProviderInfo;
  market: MarketStatus;
  indices: IndexQuote[];
  macro: MacroSnapshot | null;
  /** Buy / add candidates, sorted by score desc */
  buys: SignalResult[];
  /** Sell / trim / underweight candidates, sorted by score desc */
  sells: SignalResult[];
  universeSize: number;
  disclaimer: string;
}

export interface NewsItem {
  id: string;
  symbol: string | null;
  title: string;
  summary: string;
  source: string;
  url: string;
  publishedAt: number;
  category: "news" | "filings" | "earnings" | "analyst" | "social";
  sentiment: number;
  tickers: string[];
}

export interface SourcesResponse {
  symbol: string;
  generatedAt: number;
  mode: "live" | "demo";
  items: NewsItem[];
  sentiment: {
    score: number;
    label: "bearish" | "neutral" | "bullish";
    positive: number;
    neutral: number;
    negative: number;
    sampleSize: number;
  };
}

export type WatchlistSortKey =
  | "score"
  | "price"
  | "changePct"
  | "rsi"
  | "rvol"
  | "sector"
  | "symbol"
  | "riskReward";

export interface StrategyWeightConfig {
  "trend-pullback": number;
  "breakout-volume": number;
  "mean-reversion": number;
  "relative-strength": number;
}
