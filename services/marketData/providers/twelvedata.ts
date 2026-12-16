import type { Candle, Interval } from "@/lib/types";
import { normalizeCandles } from "@/services/marketData/types";
import type { MarketDataProvider } from "@/services/marketData/types";

const INTERVAL: Record<Interval, string> = {
  "15m": "15min",
  "1h": "1h",
  "4h": "4h",
  "1D": "1day",
  "1W": "1week",
};

interface TwelveValue {
  datetime: string;
  open: string;
  high: string;
  low: string;
  close: string;
  volume?: string;
}

function toSeconds(value: string): number {
  const raw = value.trim();
  if (raw.length === 10) return Math.floor(Date.parse(`${raw}T00:00:00Z`) / 1000);
  const iso = raw.includes("T") ? raw : raw.replace(" ", "T");
  const zoned = /Z$|[+-]\d{2}:?\d{2}$/.test(iso) ? iso : `${iso}Z`;
  return Math.floor(Date.parse(zoned) / 1000);
}

/** Twelve Data returns newest first and numbers as strings. */
export function parseTwelveDataValues(values: TwelveValue[]): Candle[] {
  return normalizeCandles(
    values.map((row) => ({
      time: toSeconds(row.datetime),
      open: Number(row.open),
      high: Number(row.high),
      low: Number(row.low),
      close: Number(row.close),
      volume: Number(row.volume ?? 0),
    })),
  );
}

/**
 * Twelve Data time_series (free Basic plan).
 * - Real-time US prices come from venues that need no exchange licence (~5% of volume).
 * - Free tier: 8 credits/min, 800 credits/day; one symbol costs one credit.
 * - Internal use only; display/redistribution needs a paid plan.
 */
export function createTwelveDataProvider(apiKey: string): MarketDataProvider {
  const key = apiKey.trim();

  return {
    id: "twelvedata",
    label: "Twelve Data",
    live: true,
    meta: {
      source: "Twelve Data",
      delay: "Real-time (no exchange licence, ~5% of volume)",
      coverage:
        "Free Basic plan: 8 credits/min, 800 credits/day, single-venue real-time. Internal use only.",
      limits: { perMinute: 8, perDay: 800 },
    },
    async getCandles(symbol: string, interval: Interval, limit: number): Promise<Candle[]> {
      const params = new URLSearchParams({
        symbol,
        interval: INTERVAL[interval],
        outputsize: String(Math.min(Math.max(limit, 1), 5000)),
        timezone: "UTC",
        apikey: key,
      });
      const url = `https://api.twelvedata.com/time_series?${params.toString()}`;
      const res = await fetch(url, {
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      const payload = (await res.json()) as {
        status?: string;
        values?: TwelveValue[];
        message?: string;
        code?: number;
      };
      if (!res.ok || payload.status === "error") {
        throw new Error(
          `Twelve Data HTTP ${res.status}${payload.message ? `: ${payload.message}` : ""}`,
        );
      }
      if (!payload.values || payload.values.length === 0) {
        throw new Error(`Twelve Data returned no bars for ${symbol}`);
      }
      return parseTwelveDataValues(payload.values).slice(-limit);
    },
  };
}
