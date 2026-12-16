import type { Candle, Interval } from "@/lib/types";
import { normalizeCandles } from "@/services/marketData/types";
import type { MarketDataProvider } from "@/services/marketData/types";

/**
 * Keyless public feed (Yahoo Finance chart endpoint).
 *
 * Purpose: a working dashboard before any vendor key exists. It returns real
 * US OHLCV bars, so the app no longer needs synthetic prices for a test run.
 * It is NOT a licensed API: no SLA, no support, and automated use is outside
 * Yahoo's terms. Keep it for private testing and switch to a vendor adapter
 * (Alpaca, Twelve Data, Tiingo, …) before the site is public.
 */

const RANGE: Record<Interval, string> = {
  "15m": "60d",
  "1h": "2y",
  "4h": "2y",
  "1D": "5y",
  "1W": "10y",
};

const YAHOO_INTERVAL: Record<Exclude<Interval, "4h">, string> = {
  "15m": "15m",
  "1h": "1h",
  "1D": "1d",
  "1W": "1wk",
};

/** Yahoo uses "-" for share classes and "^" for indices. */
const SYMBOL_MAP: Record<string, string> = {
  VIX: "^VIX",
  TNX: "^TNX",
  SPX: "^GSPC",
  DJI: "^DJI",
  NDX: "^NDX",
};

export function yahooSymbol(symbol: string): string {
  const upper = symbol.trim().toUpperCase();
  if (SYMBOL_MAP[upper]) return SYMBOL_MAP[upper];
  return upper.replace(/\./g, "-");
}

interface YahooQuote {
  open?: (number | null)[];
  high?: (number | null)[];
  low?: (number | null)[];
  close?: (number | null)[];
  volume?: (number | null)[];
}

export interface YahooChartResult {
  meta?: { symbol?: string; regularMarketPrice?: number; regularMarketTime?: number };
  timestamp?: number[];
  indicators?: { quote?: YahooQuote[] };
}

/** Bars with null OHLC values (holidays, partial sessions) are dropped. */
export function parseYahooChart(result: YahooChartResult): Candle[] {
  const timestamps = result.timestamp ?? [];
  const quote = result.indicators?.quote?.[0];
  if (!quote || timestamps.length === 0) return [];

  const candles: Candle[] = [];
  for (let i = 0; i < timestamps.length; i += 1) {
    const open = quote.open?.[i];
    const high = quote.high?.[i];
    const low = quote.low?.[i];
    const close = quote.close?.[i];
    if (
      typeof open !== "number" ||
      typeof high !== "number" ||
      typeof low !== "number" ||
      typeof close !== "number"
    ) {
      continue;
    }
    candles.push({
      time: Math.floor(timestamps[i]),
      open,
      high,
      low,
      close,
      volume: typeof quote.volume?.[i] === "number" ? (quote.volume[i] as number) : 0,
    });
  }
  // Yahoo appends a flat placeholder bar (no trades yet) for the open bucket.
  while (candles.length > 1) {
    const last = candles[candles.length - 1];
    if (last.volume === 0 && last.high === last.low) candles.pop();
    else break;
  }
  return normalizeCandles(candles);
}

/**
 * Yahoo adds a second bar for the open week (timestamped at the last trade, same
 * close as the week bar). It duplicates the candle and makes the week change 0%.
 */
export function dedupeWeekly(candles: Candle[]): Candle[] {
  if (candles.length < 2) return candles;
  const last = candles[candles.length - 1];
  const prev = candles[candles.length - 2];
  const gapDays = (last.time - prev.time) / 86_400;
  if (gapDays < 5 && Math.abs(last.close - prev.close) < 1e-9) return candles.slice(0, -1);
  return candles;
}

/** Yahoo has no 4-hour interval; merge hourly bars into UTC 4-hour buckets. */
export function aggregateCandles(candles: Candle[], bucketSeconds: number): Candle[] {
  const buckets = new Map<number, Candle>();
  for (const candle of candles) {
    const key = Math.floor(candle.time / bucketSeconds) * bucketSeconds;
    const current = buckets.get(key);
    if (!current) {
      buckets.set(key, { ...candle, time: key });
      continue;
    }
    current.high = Math.max(current.high, candle.high);
    current.low = Math.min(current.low, candle.low);
    current.close = candle.close;
    current.volume += candle.volume;
  }
  return normalizeCandles([...buckets.values()]);
}

/**
 * A Worker invocation may only make a limited number of outbound requests, and
 * every retry costs one of them. Yahoo also answers bursts from shared
 * Cloudflare addresses with 429. A small queue keeps a full scan inside the
 * budget: four parallel bars at a time, one retry per symbol.
 */
const MAX_CONCURRENT = 4;
const globalQueue = globalThis as unknown as {
  __signalDeskFeedActive?: number;
  __signalDeskFeedWaiting?: Array<() => void>;
};
const waiting: Array<() => void> = (globalQueue.__signalDeskFeedWaiting ??= []);
let active = globalQueue.__signalDeskFeedActive ?? 0;

async function withSlot<T>(task: () => Promise<T>): Promise<T> {
  if (active >= MAX_CONCURRENT) {
    await new Promise<void>((resolve) => waiting.push(resolve));
  }
  active += 1;
  globalQueue.__signalDeskFeedActive = active;
  try {
    return await task();
  } finally {
    active -= 1;
    globalQueue.__signalDeskFeedActive = active;
    waiting.shift()?.();
  }
}

export function createPublicFeedProvider(): MarketDataProvider {
  return {
    id: "public",
    label: "Yahoo Finance public feed",
    live: true,
    meta: {
      source: "Yahoo Finance",
      delay: "Public feed · may be delayed ~15 min",
      coverage:
        "No key needed. Unofficial chart endpoint without SLA: day, week and intraday bars for US tickers. Private testing only; add a vendor key for production.",
      // Self-imposed politeness cap, not a published vendor limit. It must cover
      // a burst of interval switches: one scan is 19 requests.
      limits: { perMinute: 180 },
    },
    async getCandles(symbol: string, interval: Interval, limit: number): Promise<Candle[]> {
      const native = interval === "4h" ? "1h" : interval;
      const params = new URLSearchParams({
        range: RANGE[interval],
        interval: YAHOO_INTERVAL[native],
        includePrePost: "false",
      });
      const query = `${encodeURIComponent(yahooSymbol(symbol))}?${params.toString()}`;
      let res: Response | undefined;
      let lastStatus = 0;
      // One retry on the other host: Yahoo answers 429 from one edge while the other works.
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const host = attempt === 0 ? "query1" : "query2";
        res = await withSlot(() =>
          fetch(`https://${host}.finance.yahoo.com/v8/finance/chart/${query}`, {
            cache: "no-store",
            signal: AbortSignal.timeout(8000),
            headers: {
              Accept: "application/json",
              "User-Agent": "Mozilla/5.0 (compatible; SignalDesk/1.0)",
            },
          }),
        );
        lastStatus = res.status;
        if (res.ok) break;
        if (res.status !== 429 && res.status < 500) break;
        await new Promise((resolve) => setTimeout(resolve, 300 + attempt * 250));
      }
      if (!res?.ok) throw new Error(`Yahoo HTTP ${lastStatus}`);
      const payload = (await res.json()) as {
        chart?: { result?: YahooChartResult[]; error?: { description?: string } };
      };
      const result = payload.chart?.result?.[0];
      if (!result) {
        throw new Error(`Yahoo: ${payload.chart?.error?.description ?? "no chart data"}`);
      }
      let candles = parseYahooChart(result);
      if (interval === "4h") candles = aggregateCandles(candles, 4 * 60 * 60);
      if (interval === "1W") candles = dedupeWeekly(candles);
      if (candles.length === 0) throw new Error(`Yahoo returned no bars for ${symbol}`);
      return candles.slice(-limit);
    },
  };
}
