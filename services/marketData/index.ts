/**
 * Market data facade.
 *
 * - Server-only module: reads API keys from environment variables.
 * - Picks a live provider when a key exists, otherwise the deterministic demo feed.
 * - Free adapters (Alpaca, Twelve Data, Tiingo) are preferred when MARKET_DATA_PROVIDER is unset.
 * - Derives cache TTL and browser poll interval from the vendor's plan limits, so a
 *   free tier does not answer with 429 and drop to demo data on the first refresh.
 * - Keeps the last good live bars and serves them when a vendor call fails.
 * - Never sends keys or raw vendor URLs to the browser.
 */
import type {
  Candle,
  IndexQuote,
  Interval,
  ProviderInfo,
  ProviderMode,
  SymbolMeta,
} from "@/lib/types";
import { BENCHMARKS, resolveSymbolMeta } from "@/lib/universe";
import { demoCandlesFor } from "@/services/marketData/demo";
import { createAlpacaProvider } from "@/services/marketData/providers/alpaca";
import { createTwelveDataProvider } from "@/services/marketData/providers/twelvedata";
import { createTiingoProvider } from "@/services/marketData/providers/tiingo";
import { createPolygonProvider } from "@/services/marketData/providers/polygon";
import { createFinnhubProvider } from "@/services/marketData/providers/finnhub";
import { createAlphaVantageProvider } from "@/services/marketData/providers/alphavantage";
import { createPublicFeedProvider } from "@/services/marketData/providers/publicfeed";
import { normalizeCandles } from "@/services/marketData/types";
import type { LoadedCandles, MarketDataProvider } from "@/services/marketData/types";
import {
  RateGuard,
  autoCacheTtlSeconds,
  pollMsForTtl,
} from "@/services/marketData/rateLimits";
import { fmtDuration } from "@/lib/format";

const demoProvider: MarketDataProvider = {
  id: "demo",
  label: "Signal Desk demo feed",
  live: false,
  meta: {
    source: "Demo feed",
    delay: "Simulated",
    coverage: "Deterministic synthetic OHLCV per symbol and interval. Not real prices.",
  },
  async getCandles(symbol, interval, limit) {
    const meta = resolveSymbolMeta(symbol) ?? fallbackMeta(symbol);
    return demoCandlesFor(meta, interval, limit);
  },
};

function fallbackMeta(symbol: string): SymbolMeta {
  return {
    symbol,
    name: symbol,
    sector: "Unclassified",
    exchange: "NASDAQ",
    basePrice: 100,
    demoProfile: "range",
    description: "",
  };
}

function trimmed(value: string | undefined): string | undefined {
  const clean = value?.trim();
  return clean && clean.length > 0 ? clean : undefined;
}

/**
 * Keyed free adapters first, then the keyless public feed, so a configured free
 * key always wins unless MARKET_DATA_PROVIDER says otherwise.
 */
const FREE_FIRST = [
  "alpaca",
  "twelvedata",
  "tiingo",
  "polygon",
  "finnhub",
  "alphavantage",
  "public",
];

interface ProviderChoice {
  id: string;
  ready: boolean;
  make: () => MarketDataProvider;
}

function providerChoices(): ProviderChoice[] {
  const env = process.env;
  const alpacaKey = trimmed(env.ALPACA_API_KEY_ID);
  const alpacaSecret = trimmed(env.ALPACA_API_SECRET_KEY);
  const twelveKey = trimmed(env.TWELVEDATA_API_KEY);
  const tiingoToken = trimmed(env.TIINGO_API_TOKEN);
  const polygonKey = trimmed(env.POLYGON_API_KEY);
  const finnhubKey = trimmed(env.FINNHUB_API_KEY);
  const alphaKey = trimmed(env.ALPHAVANTAGE_API_KEY);

  return [
    {
      id: "alpaca",
      ready: Boolean(alpacaKey && alpacaSecret),
      make: () =>
        createAlpacaProvider({
          keyId: alpacaKey!,
          secret: alpacaSecret!,
          feed: env.ALPACA_FEED,
        }),
    },
    {
      id: "twelvedata",
      ready: Boolean(twelveKey),
      make: () => createTwelveDataProvider(twelveKey!),
    },
    {
      id: "tiingo",
      ready: Boolean(tiingoToken),
      make: () => createTiingoProvider(tiingoToken!),
    },
    {
      id: "polygon",
      ready: Boolean(polygonKey),
      make: () => createPolygonProvider(polygonKey!),
    },
    {
      id: "finnhub",
      ready: Boolean(finnhubKey),
      make: () => createFinnhubProvider(finnhubKey!),
    },
    {
      id: "alphavantage",
      ready: Boolean(alphaKey),
      make: () => createAlphaVantageProvider(alphaKey!),
    },
    {
      // Real prices without a key: enough for a private test run.
      id: "public",
      ready: true,
      make: () => createPublicFeedProvider(),
    },
  ];
}

function resolveProvider(): { provider: MarketDataProvider; note: string } {
  const forceDemo = (process.env.FORCE_DEMO_MODE ?? "").toLowerCase() === "true";
  if (forceDemo) {
    return { provider: demoProvider, note: "FORCE_DEMO_MODE=true · synthetic OHLCV" };
  }

  const preferred = (process.env.MARKET_DATA_PROVIDER ?? "").trim().toLowerCase();
  if (preferred === "demo") {
    return { provider: demoProvider, note: "demo selected via MARKET_DATA_PROVIDER · synthetic OHLCV" };
  }
  const choices = providerChoices();
  const ordered = [
    ...choices.filter((choice) => choice.id === preferred),
    ...FREE_FIRST.map((id) => choices.find((choice) => choice.id === id)).filter(
      (choice): choice is ProviderChoice => choice !== undefined && choice.id !== preferred,
    ),
  ];

  for (const choice of ordered) {
    if (choice.ready) {
      return {
        provider: choice.make(),
        note:
          choice.id === "public"
            ? "public feed · no key needed, unofficial endpoint for private testing"
            : `${choice.id} live API · key read server-side`,
      };
    }
  }
  return {
    provider: demoProvider,
    note: "No market data source configured · synthetic demo stream",
  };
}

const resolved = resolveProvider();

/** MARKET_CACHE_TTL is a floor; the vendor plan limit can require a bigger value. */
function envTtl(): number {
  const parsed = Number(process.env.MARKET_CACHE_TTL);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 45;
}

/** The synthetic feed has no vendor budget, so it stays responsive. */
const DEMO_TTL_SECONDS = 15;

const providerTtl = resolved.provider.live
  ? autoCacheTtlSeconds(resolved.provider.meta, envTtl())
  : DEMO_TTL_SECONDS;

let runtime: { mode: ProviderMode; detail: string } = {
  mode: resolved.provider.live ? "live" : "demo",
  detail: resolved.note,
};

/**
 * Provider info for the UI. A route can pass an override when its own response
 * mixes live bars with demo fallback bars (for example while a free-plan budget
 * still warms up the cache), so the badge never claims live data it does not have.
 */
export function getProviderDescriptor(override?: {
  mode?: ProviderMode;
  detail?: string;
}): ProviderInfo {
  const provider = resolved.provider;
  const meta = provider.meta;
  const mode = override?.mode ?? runtime.mode;
  const live = mode === "live";
  const ttl = mode === "demo-fallback" ? Math.min(providerTtl, 30) : providerTtl;
  return {
    id: provider.id,
    label: provider.label,
    mode,
    live,
    note: override?.detail ?? runtime.detail,
    source: live ? meta.source : demoProvider.meta.source,
    delay: live ? meta.delay : mode === "demo-fallback" ? "Simulated (fallback)" : "Simulated",
    coverage: live ? meta.coverage : demoProvider.meta.coverage,
    cacheTtlSeconds: ttl,
    pollMs: pollMsForTtl(ttl),
  };
}

// --- in-process cache ------------------------------------------------------

interface CacheEntry<T> {
  value: T;
  expires: number;
}

const globalCache = globalThis as unknown as {
  __signalDeskCache?: Map<string, CacheEntry<unknown>>;
  __signalDeskGuard?: RateGuard;
};
const cache: Map<string, CacheEntry<unknown>> =
  globalCache.__signalDeskCache ?? new Map<string, CacheEntry<unknown>>();
globalCache.__signalDeskCache = cache;

const guard = globalCache.__signalDeskGuard ?? new RateGuard(resolved.provider.meta.limits);
globalCache.__signalDeskGuard = guard;

function cacheRead<T>(key: string): CacheEntry<T> | undefined {
  return cache.get(key) as CacheEntry<T> | undefined;
}

function cacheWrite<T>(key: string, value: T, ttlSeconds: number): T {
  cache.set(key, { value, expires: Date.now() + ttlSeconds * 1000 });
  return value;
}

/** Keep real bars for a short while longer instead of falling back to demo data. */
const RETRY_SECONDS = 30;

function demoFor(symbol: string, interval: Interval, limit: number): LoadedCandles {
  const meta = resolveSymbolMeta(symbol) ?? fallbackMeta(symbol);
  return {
    candles: normalizeCandles(demoCandlesFor(meta, interval, limit)),
    source: "demo",
  };
}

// --- public API ------------------------------------------------------------

export async function loadCandles(
  symbol: string,
  interval: Interval,
  limit = 260,
): Promise<LoadedCandles> {
  const upper = symbol.trim().toUpperCase();
  const provider = resolved.provider;
  const key = `candles:${provider.id}:${upper}:${interval}:${limit}`;
  const hit = cacheRead<LoadedCandles>(key);
  const now = Date.now();

  if (hit && hit.expires > now) return hit.value;

  if (!provider.live) {
    return cacheWrite(key, demoFor(upper, interval, limit), providerTtl);
  }

  if (!guard.take()) {
    const wait = fmtDuration(guard.waitSeconds());
    if (hit) {
      runtime = {
        mode: "live",
        detail: `${resolved.note} · plan budget used, cached bars for ${wait}`,
      };
      cacheWrite(key, hit.value, RETRY_SECONDS);
      return hit.value;
    }
    runtime = {
      mode: "demo-fallback",
      detail: `${provider.label} free-plan budget is spread per minute · next batch in ${wait}, demo rows fill the gap`,
    };
    return cacheWrite(key, demoFor(upper, interval, limit), RETRY_SECONDS);
  }

  try {
    const candles = normalizeCandles(await provider.getCandles(upper, interval, limit));
    if (candles.length < 60) throw new Error(`${provider.id}: too few bars`);
    runtime = { mode: "live", detail: resolved.note };
    return cacheWrite(key, { candles, source: "live" as const }, providerTtl);
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown provider error";
    if (hit) {
      // Real bars beat synthetic ones, even when they are a little old.
      runtime = {
        mode: "live",
        detail: `${resolved.note} · ${message}, cached bars served`,
      };
      cacheWrite(key, hit.value, RETRY_SECONDS);
      return hit.value;
    }
    runtime = {
      mode: "demo-fallback",
      detail: `${provider.label} request failed (${message}) · demo stream in use`,
    };
    return cacheWrite(key, demoFor(upper, interval, limit), RETRY_SECONDS);
  }
}

export async function loadBenchmarkCandles(
  interval: Interval,
  symbol = "SPY",
  limit = 260,
): Promise<Candle[]> {
  const loaded = await loadCandles(symbol, interval, limit);
  return loaded.candles;
}

/** Index tape. Uses the same cache keys as the benchmark load, so no extra vendor calls. */
export async function loadIndexQuotes(interval: Interval): Promise<IndexQuote[]> {
  const list = await Promise.all(
    BENCHMARKS.map(async (benchmark): Promise<IndexQuote | null> => {
      try {
        const { candles } = await loadCandles(benchmark.symbol, interval, 260);
        if (candles.length < 2) return null;
        const last = candles[candles.length - 1];
        const prev = candles[candles.length - 2];
        const change = last.close - prev.close;
        return {
          symbol: benchmark.symbol,
          name: benchmark.name,
          price: last.close,
          change,
          changePct: prev.close ? (change / prev.close) * 100 : 0,
        };
      } catch {
        return null;
      }
    }),
  );
  return list.filter((item): item is IndexQuote => item !== null);
}

export function clearMarketCache(): void {
  cache.clear();
}

export { demoProvider, providerTtl };
