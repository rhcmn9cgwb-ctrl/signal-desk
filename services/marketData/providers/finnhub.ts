import type { Candle, Interval } from "@/lib/types";
import { normalizeCandles } from "@/services/marketData/types";
import type { MarketDataProvider } from "@/services/marketData/types";

const RESOLUTION: Record<Interval, string> = {
  "15m": "15",
  "1h": "60",
  "4h": "240",
  "1D": "D",
  "1W": "W",
};

const SECONDS: Record<Interval, number> = {
  "15m": 900,
  "1h": 3600,
  "4h": 14400,
  "1D": 86400,
  "1W": 604800,
};

interface FinnhubCandles {
  s: string;
  t?: number[];
  o?: number[];
  h?: number[];
  l?: number[];
  c?: number[];
  v?: number[];
}

export function createFinnhubProvider(apiKey: string): MarketDataProvider {
  return {
    id: "finnhub",
    label: "Finnhub",
    live: true,
    meta: {
      source: "Finnhub",
      delay: "Real-time quote · candle freshness plan-dependent",
      coverage:
        "Free plan: 60 calls/min, personal use. Historical candles need a paid market data plan.",
      limits: { perMinute: 60 },
    },
    async getCandles(symbol: string, interval: Interval, limit: number): Promise<Candle[]> {
      const to = Math.floor(Date.now() / 1000);
      const from = to - SECONDS[interval] * limit * 2;
      const url =
        `https://finnhub.io/api/v1/stock/candle?symbol=${encodeURIComponent(symbol)}` +
        `&resolution=${RESOLUTION[interval]}&from=${from}&to=${to}` +
        `&token=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) throw new Error(`Finnhub HTTP ${res.status}`);
      const payload = (await res.json()) as FinnhubCandles;
      if (payload.s !== "ok" || !payload.t || !payload.o || !payload.c) {
        throw new Error(`Finnhub returned no bars for ${symbol}`);
      }
      const candles: Candle[] = payload.t.map((time, i) => ({
        time,
        open: payload.o![i],
        high: payload.h![i],
        low: payload.l![i],
        close: payload.c![i],
        volume: payload.v?.[i] ?? 0,
      }));
      return normalizeCandles(candles).slice(-limit);
    },
  };
}
