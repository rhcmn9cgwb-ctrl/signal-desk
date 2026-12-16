import type { Candle, Interval } from "@/lib/types";
import { normalizeCandles } from "@/services/marketData/types";
import type { MarketDataProvider } from "@/services/marketData/types";

const RANGE: Record<Interval, { mult: number; span: string; seconds: number }> = {
  "15m": { mult: 15, span: "minute", seconds: 900 },
  "1h": { mult: 60, span: "minute", seconds: 3600 },
  "4h": { mult: 240, span: "minute", seconds: 14400 },
  "1D": { mult: 1, span: "day", seconds: 86400 },
  "1W": { mult: 1, span: "week", seconds: 604800 },
};

interface PolygonBar {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export function createPolygonProvider(apiKey: string): MarketDataProvider {
  return {
    id: "polygon",
    label: "Polygon.io",
    live: true,
    meta: {
      source: "Polygon.io",
      delay: "15 min delayed (paid plans)",
      coverage:
        "Starter and above: unlimited calls, 15-min delay. Free Basic: end-of-day, 5 calls/min.",
      limits: { perMinute: 5 },
    },
    async getCandles(symbol: string, interval: Interval, limit: number): Promise<Candle[]> {
      const cfg = RANGE[interval];
      const to = Date.now();
      const from = to - cfg.seconds * 1000 * Math.min(limit * 2, 720);
      const url =
        `https://api.polygon.io/v2/aggs/ticker/${encodeURIComponent(symbol)}/range/` +
        `${cfg.mult}/${cfg.span}/${new Date(from).toISOString().slice(0, 10)}/` +
        `${new Date(to).toISOString().slice(0, 10)}` +
        `?adjusted=true&sort=asc&limit=${Math.max(limit, 120)}&apiKey=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(`Polygon HTTP ${res.status}`);
      const payload = (await res.json()) as { results?: PolygonBar[]; status?: string };
      if (!payload.results || payload.results.length === 0) {
        throw new Error(`Polygon returned no bars for ${symbol}`);
      }
      const candles = payload.results.map((bar) => ({
        time: Math.floor(bar.t / 1000),
        open: bar.o,
        high: bar.h,
        low: bar.l,
        close: bar.c,
        volume: bar.v,
      }));
      return normalizeCandles(candles).slice(-limit);
    },
  };
}
