import type { Candle, Interval } from "@/lib/types";

/** Published vendor limits for the free plan, used to auto-tune cache and polling. */
export interface RateLimits {
  perMinute?: number;
  perHour?: number;
  perDay?: number;
}

/** Source and freshness details that the UI shows next to the provider. */
export interface ProviderMeta {
  source: string;
  delay: string;
  coverage: string;
  /** Free-plan request budget. Omit for the demo feed. */
  limits?: RateLimits;
}

/** Minimal contract every market data adapter must implement. */
export interface MarketDataProvider {
  id: string;
  label: string;
  /** True when a server-side API key is configured and calls go to a real vendor. */
  live: boolean;
  meta: ProviderMeta;
  getCandles(symbol: string, interval: Interval, limit: number): Promise<Candle[]>;
}

export interface LoadedCandles {
  candles: Candle[];
  source: "live" | "demo" | "demo-fallback";
}

export function isValidCandle(c: Candle): boolean {
  return (
    Number.isFinite(c.time) &&
    Number.isFinite(c.open) &&
    Number.isFinite(c.high) &&
    Number.isFinite(c.low) &&
    Number.isFinite(c.close) &&
    Number.isFinite(c.volume) &&
    c.close > 0 &&
    c.high >= c.low
  );
}

export function normalizeCandles(candles: Candle[]): Candle[] {
  const byTime = new Map<number, Candle>();
  for (const candle of candles) {
    if (!isValidCandle(candle)) continue;
    byTime.set(Math.floor(candle.time), candle);
  }
  return [...byTime.values()].sort((a, b) => a.time - b.time);
}

export async function fetchJson(
  url: string,
  label: string,
  timeoutMs = 8000,
): Promise<unknown> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      cache: "no-store",
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) {
      throw new Error(`${label} HTTP ${res.status}`);
    }
    return (await res.json()) as unknown;
  } finally {
    clearTimeout(timeout);
  }
}
