/**
 * Engine + demo-feed self test. Run with `npm run test:engine`.
 * No network, no framework: deterministic assertions with a readable report.
 */
import assert from "node:assert/strict";
import { sma, ema, rsi, atr, bollinger, relativeVolume, pctChange } from "@/engine/technicalAnalysis/indicators";
import { buildIndicatorSnapshot } from "@/engine/technicalAnalysis/snapshot";
import { detectPatterns, detectStructure, detectLevels, findSwings } from "@/engine/technicalAnalysis/patterns";
import { buildTradeSetup } from "@/engine/technicalAnalysis/tradeSetup";
import { analyzeSymbol } from "@/engine/analysis";
import { generateDemoCandles, demoCandlesFor } from "@/services/marketData/demo";
import { parseAlpacaBars } from "@/services/marketData/providers/alpaca";
import { parseTwelveDataValues } from "@/services/marketData/providers/twelvedata";
import { parseTiingoRows } from "@/services/marketData/providers/tiingo";
import {
  UNIVERSE,
  BENCHMARKS,
  WATCHLIST_PART_SIZE,
  WATCHLIST_PARTS,
  resolveSymbolMeta,
  watchlistPart,
  watchlistSlice,
} from "@/lib/universe";
import { autoCacheTtlSeconds, pollMsForTtl, RateGuard, CALLS_PER_REFRESH } from "@/services/marketData/rateLimits";
import { createTwelveDataProvider } from "@/services/marketData/providers/twelvedata";
import { createTiingoProvider } from "@/services/marketData/providers/tiingo";
import { createAlpacaProvider } from "@/services/marketData/providers/alpaca";
import { parseYahooChart, aggregateCandles, yahooSymbol, dedupeWeekly } from "@/services/marketData/providers/publicfeed";
import { extractFundamentals, fundamentalsCacheKey } from "@/services/fundamentals/sec";
import { scoreFundamentals, fundamentalAdjustment, getReferenceFundamentals } from "@/lib/fundamentals";
import { macroAdjustment, inflationYoY, parseCpiCsv } from "@/lib/macro";
import { INTERVALS } from "@/lib/types";
import type { Candle, Interval } from "@/lib/types";

let passed = 0;
const failures: string[] = [];

function check(name: string, fn: () => void): void {
  try {
    fn();
    passed += 1;
  } catch (error) {
    failures.push(`${name}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function makeCandles(closes: number[], volume = 1_000_000): Candle[] {
  return closes.map((close, i) => {
    const open = i === 0 ? close : closes[i - 1];
    return {
      time: 1_700_000_000 + i * 86400,
      open,
      high: Math.max(open, close) * 1.004,
      low: Math.min(open, close) * 0.996,
      close,
      volume,
    };
  });
}

check("SMA matches hand calculation", () => {
  const out = sma([1, 2, 3, 4, 5], 3);
  assert.equal(out[1], Number.NaN);
  assert.equal(Math.round(out[2] * 1000) / 1000, 2);
  assert.equal(Math.round(out[4] * 1000) / 1000, 4);
});

check("EMA is seeded and monotonic on a rising series", () => {
  const out = ema([1, 2, 3, 4, 5, 6], 3);
  assert.equal(out[0], 1);
  assert.ok(out[5] > out[2]);
  assert.ok(out[5] < 6);
});

check("RSI saturates near 100 for a monotonic rise", () => {
  const values = Array.from({ length: 40 }, (_, i) => 100 + i);
  const out = rsi(values, 14);
  assert.ok(out[out.length - 1] > 95);
});

check("RSI saturates near 0 for a monotonic fall", () => {
  const values = Array.from({ length: 40 }, (_, i) => 200 - i);
  const out = rsi(values, 14);
  assert.ok(out[out.length - 1] < 5);
});

check("ATR is positive and bounded by the bar ranges", () => {
  const candles = makeCandles(Array.from({ length: 40 }, (_, i) => 100 + Math.sin(i) * 3));
  const out = atr(candles, 14);
  const last = out[out.length - 1];
  assert.ok(last > 0);
  assert.ok(last < 20);
});

check("Bollinger bands are ordered and tighten on flat data", () => {
  const flat = bollinger(new Array(40).fill(100), 20, 2);
  assert.equal(flat.upper.at(-1), 100);
  assert.equal(flat.lower.at(-1), 100);
  const wide = bollinger(Array.from({ length: 40 }, (_, i) => 100 + (i % 2) * 5), 20, 2);
  assert.ok((wide.upper.at(-1) ?? 0) > (wide.middle.at(-1) ?? 0));
  assert.ok((wide.lower.at(-1) ?? 0) < (wide.middle.at(-1) ?? 0));
});

check("RVOL reacts to the last bar volume", () => {
  const candles = makeCandles(new Array(30).fill(100), 1_000_000);
  candles[candles.length - 1].volume = 3_000_000;
  assert.ok(relativeVolume(candles, 20) > 2.5);
});

check("percentChange handles the baseline", () => {
  assert.equal(pctChange(100, 110), 10);
  assert.equal(pctChange(0, 5), 0);
});

check("Indicator snapshot exposes complete values", () => {
  const candles = makeCandles(Array.from({ length: 260 }, (_, i) => 100 * (1 + i * 0.002 + Math.sin(i / 5) * 0.01)));
  const snap = buildIndicatorSnapshot(candles, "1D");
  for (const key of ["ema20", "ema50", "ema200", "sma200", "rsi14", "atr14", "rvol"]) {
    const value = snap[key as keyof typeof snap] as number;
    assert.ok(Number.isFinite(value), `${key} must be finite`);
  }
  assert.ok(snap.rsi14 >= 0 && snap.rsi14 <= 100);
  assert.ok(snap.bollinger.upper > snap.bollinger.lower);
});

check("Swing detection finds local extremes", () => {
  const closes = [10, 11, 12, 13, 14, 13, 12, 11, 10, 9, 8, 9, 10, 11, 12];
  const swings = findSwings(makeCandles(closes), 2);
  assert.ok(swings.some((s) => s.kind === "high"));
});

check("Structure detects a clean uptrend", () => {
  const closes: number[] = [];
  let price = 100;
  for (let i = 0; i < 120; i += 1) {
    price *= 1 + (i % 24 < 16 ? 0.006 : -0.002);
    closes.push(price);
  }
  const structure = detectStructure(makeCandles(closes));
  assert.equal(structure.trend, "uptrend");
});

check("Patterns fire on a constructed range breakout", () => {
  const closes: number[] = [];
  for (let i = 0; i < 70; i += 1) closes.push(100 + (i % 2 === 0 ? 0.4 : -0.4));
  closes.push(101.5, 102.4, 103.6);
  const candles = makeCandles(closes, 1_000_000);
  candles[candles.length - 1].volume = 3_500_000;
  const rsiSeries = rsi(closes, 14);
  const hits = detectPatterns({ candles, rsiSeries });
  assert.ok(hits.some((h) => h.id === "breakout-range"), "expected breakout-range");
});

check("Levels are classified around the current price", () => {
  const closes: number[] = [];
  for (let i = 0; i < 140; i += 1) closes.push(100 + Math.sin(i / 6) * 5);
  const levels = detectLevels(makeCandles(closes));
  assert.ok(levels.length > 0);
  for (const level of levels) {
    assert.ok(level.kind === "support" || level.kind === "resistance");
    assert.ok(level.price > 0);
  }
});

check("Trade setup invariants hold for buy and sell", () => {
  for (const profile of ["breakout", "pullback", "downtrend", "oversold", "distribution"] as const) {
    const meta = { ...UNIVERSE[0], symbol: `T${profile.length}`, demoProfile: profile };
    const candles = generateDemoCandles(meta, "1D");
    const indicators = buildIndicatorSnapshot(candles, "1D");
    const levels = detectLevels(candles);
    const structure = detectStructure(candles);
    for (const side of ["buy", "sell"] as const) {
      const setup = buildTradeSetup({
        side,
        strategyId: "trend-pullback",
        candles,
        indicators,
        levels,
        structure,
      });
      if (side === "buy") {
        assert.ok(setup.stop < setup.entryLow, `${profile} buy stop < entry`);
        assert.ok(setup.entryLow <= setup.entryHigh);
        assert.ok(setup.tp1 > setup.entryHigh, `${profile} buy tp1 > entry`);
        assert.ok(setup.tp2 > setup.tp1, `${profile} buy tp2 > tp1`);
      } else {
        assert.ok(setup.stop > setup.entryHigh, `${profile} sell stop > entry`);
        assert.ok(setup.tp1 < setup.entryLow, `${profile} sell tp1 < entry`);
        assert.ok(setup.tp2 < setup.tp1, `${profile} sell tp2 < tp1`);
      }
      assert.ok(setup.riskReward > 0.8);
    }
  }
});

check("Demo feed is deterministic and OHLC-consistent", () => {
  const meta = resolveSymbolMeta("NVDA")!;
  const a = generateDemoCandles(meta, "1D", 1_700_000_000_000);
  const b = generateDemoCandles(meta, "1D", 1_700_000_000_000);
  assert.deepEqual(a, b);
  for (const candle of a) {
    assert.ok(candle.high >= Math.max(candle.open, candle.close));
    assert.ok(candle.low <= Math.min(candle.open, candle.close));
    assert.ok(candle.volume > 0);
  }
});

check("Alpaca bars parse and sort ascending", () => {
  const candles = parseAlpacaBars([
    { t: "2024-01-03T15:30:00Z", o: 101, h: 102, l: 100, c: 101.5, v: 1200 },
    { t: "2024-01-02T15:30:00Z", o: 100, h: 101, l: 99, c: 100.5, v: 1000 },
  ]);
  assert.equal(candles.length, 2);
  assert.ok(candles[0].time < candles[1].time);
  assert.equal(candles[1].close, 101.5);
  assert.equal(candles[1].volume, 1200);
});

check("Twelve Data strings parse as UTC", () => {
  const candles = parseTwelveDataValues([
    {
      datetime: "2024-01-02 15:30:00",
      open: "10",
      high: "11",
      low: "9",
      close: "10.5",
      volume: "500",
    },
  ]);
  assert.equal(candles.length, 1);
  assert.equal(candles[0].close, 10.5);
  assert.equal(new Date(candles[0].time * 1000).toISOString(), "2024-01-02T15:30:00.000Z");
});

check("Twelve Data daily date parses at midnight UTC", () => {
  const candles = parseTwelveDataValues([
    { datetime: "2024-01-02", open: "10", high: "11", low: "9", close: "10.5" },
  ]);
  assert.equal(new Date(candles[0].time * 1000).toISOString(), "2024-01-02T00:00:00.000Z");
  assert.equal(candles[0].volume, 0);
});

check("Tiingo rows parse ISO dates", () => {
  const candles = parseTiingoRows([
    {
      date: "2024-01-02T00:00:00.000Z",
      open: 100,
      high: 102,
      low: 99,
      close: 101,
      volume: 900,
    },
  ]);
  assert.equal(candles.length, 1);
  assert.equal(candles[0].close, 101);
  assert.equal(new Date(candles[0].time * 1000).toISOString(), "2024-01-02T00:00:00.000Z");
});

check("Cache TTL follows the Twelve Data free plan", () => {
  const provider = createTwelveDataProvider("test");
  const ttl = autoCacheTtlSeconds(provider.meta, 45);
  // 19 calls per refresh at 8/min needs ~143 s; the 800/day budget needs ~556 s.
  assert.equal(ttl, 556);
  assert.ok(pollMsForTtl(ttl) > ttl * 1000);
});

check("Cache TTL follows the Tiingo free plan", () => {
  const provider = createTiingoProvider("test");
  const ttl = autoCacheTtlSeconds(provider.meta, 45);
  // 19 calls per refresh at 50/hour needs ~1368 s.
  assert.ok(ttl >= 1368, `expected at least 1368 s, got ${ttl}`);
});

check("Alpaca keeps the fast floor", () => {
  const provider = createAlpacaProvider({ keyId: "k", secret: "s" });
  assert.equal(autoCacheTtlSeconds(provider.meta, 45), 45);
});

check("Refresh call estimate matches the loaded symbols", () => {
  assert.equal(CALLS_PER_REFRESH, UNIVERSE.length + BENCHMARKS.length);
});

check("Rate guard stops at the per-minute budget", () => {
  const guard = new RateGuard({ perMinute: 3 });
  const start = 1_700_000_000_000;
  assert.equal(guard.take(start), true);
  assert.equal(guard.take(start), true);
  assert.equal(guard.take(start), true);
  assert.equal(guard.take(start), false);
  assert.ok(guard.waitSeconds(start) > 0 && guard.waitSeconds(start) <= 60);
  // The next rolling minute opens again.
  assert.equal(guard.take(start + 61_000), true);
});

check("Yahoo chart bars parse and skip empty rows", () => {
  const candles = parseYahooChart({
    timestamp: [1_700_000_000, 1_700_086_400, 1_700_172_800],
    indicators: {
      quote: [
        { open: [100, null, 104], high: [101, null, 105], low: [99, null, 103], close: [100.5, null, 104.5], volume: [1000, null, 1200] },
      ],
    },
  });
  assert.equal(candles.length, 2);
  assert.equal(candles[1].close, 104.5);
  assert.ok(candles[0].time < candles[1].time);

  const trimmed = parseYahooChart({
    timestamp: [1_700_000_000, 1_700_086_400],
    indicators: {
      quote: [
        { open: [100, 104], high: [101, 104], low: [99, 104], close: [100.5, 104], volume: [1000, 0] },
      ],
    },
  });
  assert.equal(trimmed.length, 1);
  assert.equal(trimmed[0].close, 100.5);
});

check("Hourly bars merge into 4-hour buckets", () => {
  const start = Math.floor(1_700_000_000 / 14_400) * 14_400;
  const hourly = Array.from({ length: 8 }, (_, i) => ({
    time: start + i * 3600,
    open: 100 + i,
    high: 101 + i,
    low: 99 + i,
    close: 100.5 + i,
    volume: 10,
  }));
  const merged = aggregateCandles(hourly, 4 * 3600);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].open, 100);
  assert.equal(merged[0].close, 103.5);
  assert.equal(merged[0].high, 104);
  assert.equal(merged[0].volume, 40);
});

check("Duplicate open-week bar is dropped", () => {
  const mon = 1_765_000_000 - ((1_765_000_000 - 345_600) % 604_800);
  const bars = [
    { time: mon - 604_800, open: 350, high: 360, low: 345, close: 358, volume: 10 },
    { time: mon, open: 348, high: 355, low: 340, close: 341, volume: 10 },
    { time: mon + 3 * 86_400, open: 348, high: 352, low: 341, close: 341, volume: 2 },
  ];
  const fixed = dedupeWeekly(bars);
  assert.equal(fixed.length, 2);
  assert.equal(dedupeWeekly(fixed).length, 2);
});

check("Macro score maps to a small signal nudge", () => {
  assert.equal(macroAdjustment(0), 0);
  assert.equal(macroAdjustment(24), 1);
  assert.equal(macroAdjustment(80), 3);
  assert.equal(macroAdjustment(-100), -3);
});

check("Inflation YoY matches calendar months across a data gap", () => {
  const series = [
    { date: "2024-09", value: 100 },
    { date: "2024-11", value: 102 },
    { date: "2025-09", value: 103 },
    { date: "2025-11", value: 105 },
    { date: "2025-12", value: 106 },
    { date: "2026-09", value: 110 },
    { date: "2026-10", value: 111 },
    { date: "2026-11", value: 113 },
  ];
  const out = inflationYoY(series);
  assert.equal(out.asOf, "2026-11");
  assert.ok(Math.abs(out.latest! - ((113 - 105) / 105) * 100) < 1e-9);
  // October has no year-ago reading (2025-10 missing), so the prior value is September.
  assert.ok(Math.abs(out.previous! - ((110 - 103) / 103) * 100) < 1e-9);
});

check("Monthly CPI mirror parser reads the BLS series", () => {
  const csv = "Date,Index,Inflation\n2025-11-01,324.122,-0.21\n2026-10-01,337.511,0.17\n2026-11-01,336.04,-0.44\n";
  const rows = parseCpiCsv(csv);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[2], { date: "2026-11", value: 336.04 });
});

check("Watchlist parts cover the universe once", () => {
  const symbols = Array.from({ length: WATCHLIST_PARTS }, (_, part) =>
    watchlistSlice(part).map((row) => row.symbol),
  ).flat();
  assert.deepEqual(symbols, UNIVERSE.map((row) => row.symbol));
  assert.equal(watchlistPart("99"), WATCHLIST_PARTS - 1);
  assert.equal(watchlistPart("-1"), 0);
  assert.equal(watchlistPart("bad"), 0);
  assert.equal(watchlistPart(null), 0);
});

check("Fundamentals cache keys stay in their own namespace", () => {
  assert.equal(fundamentalsCacheKey("entry/MSFT"), "fundamentals-v1/entry/MSFT");
  assert.equal(fundamentalsCacheKey("cik-map"), "fundamentals-v1/cik-map");
});

check("Fundamentals warm batch fits the subrequest budget", () => {
  // One CIK map request plus one company-facts request per ticker in a slice.
  const requests = 1 + WATCHLIST_PART_SIZE;
  assert.ok(requests <= 18, `warm batch would need ${requests} subrequests`);
});

check("SEC company facts become growth, margins and P/E", () => {
  const ends = ["2025-03-31", "2025-06-30", "2025-09-30", "2025-12-31", "2026-03-31"];
  const quarter = (end: string, value: number) => {
    const start = new Date(Date.parse(`${end}T00:00:00Z`) - 90 * 86_400_000).toISOString().slice(0, 10);
    return { start, end, val: value, filed: end, form: "10-Q" };
  };
  const facts = {
    facts: {
      "us-gaap": {
        RevenueFromContractWithCustomerExcludingAssessedTax: {
          units: { USD: [80, 85, 90, 95, 100].map((v, i) => quarter(ends[i], v * 1e9)) },
        },
        EarningsPerShareDiluted: {
          units: { "USD/shares": [1, 1.1, 1.2, 1.3, 1.5].map((v, i) => quarter(ends[i], v)) },
        },
        GrossProfit: {
          units: { USD: [80, 85, 90, 95, 100].map((v, i) => quarter(ends[i], v * 0.6e9)) },
        },
        NetIncomeLoss: {
          units: { USD: [80, 85, 90, 95, 100].map((v, i) => quarter(ends[i], v * 0.2e9)) },
        },
        CommonStockDividendsPerShareDeclared: {
          units: { "USD/shares": [0, 0, 0, 0, 0].map((v, i) => quarter(ends[i], v)) },
        },
      },
      dei: {
        EntityCommonStockSharesOutstanding: {
          units: { shares: [{ end: "2026-03-31", val: 1e9, filed: "2026-04-25" }] },
        },
      },
    },
  };
  const row = extractFundamentals("TEST", facts, 150, 123);
  assert.ok(row);
  assert.equal(row.source, "SEC EDGAR");
  assert.equal(Math.round(row.revenueGrowthPct!), 25);
  assert.equal(Math.round(row.epsGrowthPct!), 50);
  assert.equal(Math.round(row.grossMarginPct!), 60);
  assert.equal(Math.round(row.netMarginPct!), 20);
  assert.equal(Math.round(row.pe!), 29);
  assert.equal(Math.round(row.marketCapB!), 150);
  assert.equal(row.filedAt, "2026-03-31");
  assert.equal(row.asOf, "2026-03-31");
  assert.ok(row.score! >= 80);
  assert.equal(fundamentalAdjustment(row.score), 4);
});

check("Fundamental score and nudge stay in range", () => {
  assert.equal(scoreFundamentals({ revenueGrowthPct: 40, epsGrowthPct: 60, grossMarginPct: 80, netMarginPct: 30, pe: 18 }), 95);
  assert.equal(scoreFundamentals({ revenueGrowthPct: -30, epsGrowthPct: -50, grossMarginPct: 8, netMarginPct: -20, pe: null }), -77);
  assert.equal(fundamentalAdjustment(null), 0);
  assert.equal(fundamentalAdjustment(-100), -5);
  assert.equal(fundamentalAdjustment(100), 5);
  assert.equal(getReferenceFundamentals("AAPL")!.score, null);
});

check("Yahoo symbols map share classes and indices", () => {
  assert.equal(yahooSymbol("BRK.B"), "BRK-B");
  assert.equal(yahooSymbol("vix"), "^VIX");
  assert.equal(yahooSymbol("nvda"), "NVDA");
});

check("Demo feed differs per interval", () => {
  const meta = resolveSymbolMeta("AAPL")!;
  const daily = generateDemoCandles(meta, "1D", 1_700_000_000_000);
  const hourly = generateDemoCandles(meta, "1h", 1_700_000_000_000);
  assert.notEqual(daily.length, 0);
  assert.notEqual(daily[daily.length - 1].time, hourly[hourly.length - 1].time);
});

const report: Record<Interval, { buys: number; sells: number }> = {
  "15m": { buys: 0, sells: 0 },
  "1h": { buys: 0, sells: 0 },
  "4h": { buys: 0, sells: 0 },
  "1D": { buys: 0, sells: 0 },
  "1W": { buys: 0, sells: 0 },
};

const spy = resolveSymbolMeta("SPY")!;

for (const interval of INTERVALS) {
  const benchmarkCandles = demoCandlesFor(spy, interval);
  const rows: string[] = [];
  let buyCount = 0;
  let sellCount = 0;
  for (const meta of UNIVERSE) {
    const candles = demoCandlesFor(meta, interval);
    const analysis = analyzeSymbol(
      {
        symbol: meta.symbol,
        meta,
        candles,
        benchmarkCandles,
        interval,
        catalyst: { sentiment: 0, headlineCount: 0 },
      },
      { minScore: 1 },
    );
    assert.ok(analysis, `analysis for ${meta.symbol} ${interval}`);
    if (!analysis) continue;
    assert.ok(analysis.score >= 0 && analysis.score <= 100);
    assert.ok(analysis.tradeSetup.riskReward > 0);
    assert.ok(analysis.strategies.length === 4);
    if (analysis.side === "buy") buyCount += 1;
    else sellCount += 1;
    rows.push(
      `${meta.symbol.padEnd(5)} ${analysis.side.toUpperCase().padEnd(4)} ${String(analysis.score).padStart(3)}  ${analysis.setupLabel.padEnd(19)} RSI ${analysis.indicators.rsi14.toFixed(0).padStart(3)}  RVOL ${analysis.indicators.rvol.toFixed(2)}  R:R ${analysis.tradeSetup.riskReward.toFixed(2)}`,
    );
  }
  report[interval] = { buys: buyCount, sells: sellCount };
  console.log(`\n--- ${interval} ---`);
  console.log(rows.join("\n"));
}

check("Every interval yields both buy and sell candidates", () => {
  for (const interval of INTERVALS) {
    assert.ok(report[interval].buys >= 3, `${interval}: buys=${report[interval].buys}`);
    assert.ok(report[interval].sells >= 3, `${interval}: sells=${report[interval].sells}`);
  }
});

check("Benchmarks resolve for index tape", () => {
  assert.ok(BENCHMARKS.length >= 3);
  for (const b of BENCHMARKS) assert.ok(resolveSymbolMeta(b.symbol));
});

console.log("\n=== Signal distribution (min score 54) ===");
for (const interval of INTERVALS) {
  console.log(`${interval}: ${report[interval].buys} buy / ${report[interval].sells} sell`);
}

console.log(`\n✅ ${passed} checks passed`);
if (failures.length > 0) {
  console.error(`❌ ${failures.length} failed`);
  for (const failure of failures) console.error(` - ${failure}`);
  process.exit(1);
}
