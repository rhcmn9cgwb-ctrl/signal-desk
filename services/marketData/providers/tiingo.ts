import type { Candle, Interval } from "@/lib/types";
import { normalizeCandles } from "@/services/marketData/types";
import type { MarketDataProvider } from "@/services/marketData/types";

const RESAMPLE: Record<Interval, string> = {
  "15m": "15min",
  "1h": "1hour",
  "4h": "4hour",
  "1D": "1day",
  "1W": "1week",
};

const SECONDS: Record<Interval, number> = {
  "15m": 900,
  "1h": 3600,
  "4h": 14400,
  "1D": 86400,
  "1W": 604800,
};

interface TiingoRow {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export function parseTiingoRows(rows: TiingoRow[]): Candle[] {
  return normalizeCandles(
    rows.map((row) => ({
      time: Math.floor(new Date(row.date).getTime() / 1000),
      open: row.open,
      high: row.high,
      low: row.low,
      close: row.close,
      volume: row.volume,
    })),
  );
}

function isoDate(ts: number): string {
  return new Date(ts).toISOString().slice(0, 10);
}

/**
 * Tiingo daily/intraday prices (free Starter plan).
 * - Real-time prices are derived from several venues; no exchange licence per user.
 * - Free Starter: 50 requests/hour, 1,000/day, 500 symbols/month, internal use.
 * - Long polling only fits a handful of symbols; use Power/Commercial for the watchlist.
 */
export function createTiingoProvider(apiToken: string): MarketDataProvider {
  const token = apiToken.trim();

  return {
    id: "tiingo",
    label: "Tiingo",
    live: true,
    meta: {
      source: "Tiingo",
      delay: "Real-time (derived from several venues)",
      coverage:
        "Free Starter: 50 requests/hour, 1,000/day, 500 symbols/month, internal use only.",
      limits: { perHour: 50, perDay: 1000 },
    },
    async getCandles(symbol: string, interval: Interval, limit: number): Promise<Candle[]> {
      const end = Date.now();
      const start = end - SECONDS[interval] * limit * 8 * 1000;
      const params = new URLSearchParams({
        startDate: isoDate(start),
        endDate: isoDate(end),
        resampleFreq: RESAMPLE[interval],
        columns: "date,open,high,low,close,volume",
      });
      const url =
        `https://api.tiingo.com/tiingo/daily/${encodeURIComponent(symbol)}/prices?` +
        params.toString();
      const res = await fetch(url, {
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
        headers: {
          Accept: "application/json",
          Authorization: `Token ${token}`,
        },
      });
      if (!res.ok) throw new Error(`Tiingo HTTP ${res.status}`);
      const payload = (await res.json()) as TiingoRow[] | { detail?: string };
      if (!Array.isArray(payload)) {
        throw new Error(`Tiingo: ${payload.detail ?? "unexpected response"}`);
      }
      if (payload.length === 0) throw new Error(`Tiingo returned no bars for ${symbol}`);
      return parseTiingoRows(payload).slice(-limit);
    },
  };
}
