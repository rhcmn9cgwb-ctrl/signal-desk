import type { Candle, Interval } from "@/lib/types";
import { normalizeCandles } from "@/services/marketData/types";
import type { MarketDataProvider } from "@/services/marketData/types";

const TIMEFRAME: Record<Interval, string> = {
  "15m": "15Min",
  "1h": "1Hour",
  "4h": "4Hour",
  "1D": "1Day",
  "1W": "1Week",
};

interface AlpacaBar {
  t: string;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

/** Alpaca returns RFC3339 timestamps; keep one candle per bar timestamp. */
export function parseAlpacaBars(bars: AlpacaBar[]): Candle[] {
  return normalizeCandles(
    bars.map((bar) => ({
      time: Math.floor(new Date(bar.t).getTime() / 1000),
      open: bar.o,
      high: bar.h,
      low: bar.l,
      close: bar.c,
      volume: bar.v,
    })),
  );
}

/**
 * Alpaca Market Data (free Basic plan).
 * - Free real-time data only from the IEX venue; `ALPACA_FEED=sip` needs a paid plan.
 * - REST history on Basic excludes the latest 15 minutes.
 * - Keys: ALPACA_API_KEY_ID + ALPACA_API_SECRET_KEY (both read server-side).
 */
export function createAlpacaProvider(credentials: {
  keyId: string;
  secret: string;
  feed?: string;
}): MarketDataProvider {
  const keyId = credentials.keyId.trim();
  const secret = credentials.secret.trim();
  const feed = credentials.feed?.trim().toLowerCase() || "iex";

  return {
    id: "alpaca",
    label: "Alpaca",
    live: true,
    meta: {
      source: "Alpaca",
      delay: feed === "sip" ? "Real-time (SIP)" : "Real-time (IEX venue)",
      coverage:
        "Free Basic plan: IEX venue only, 200 calls/min, history excludes the last 15 min. Personal use.",
      limits: { perMinute: 200 },
    },
    async getCandles(symbol: string, interval: Interval, limit: number): Promise<Candle[]> {
      const params = new URLSearchParams({
        timeframe: TIMEFRAME[interval],
        limit: String(Math.min(Math.max(limit, 1), 1000)),
        adjustment: "split",
        feed,
        sort: "desc",
      });
      const url =
        `https://data.alpaca.markets/v2/stocks/${encodeURIComponent(symbol)}/bars?` +
        params.toString();
      const res = await fetch(url, {
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
        headers: {
          Accept: "application/json",
          "APCA-API-KEY-ID": keyId,
          "APCA-API-SECRET-KEY": secret,
        },
      });
      if (!res.ok) throw new Error(`Alpaca HTTP ${res.status}`);
      const payload = (await res.json()) as { bars?: AlpacaBar[]; message?: string };
      if (!payload.bars || payload.bars.length === 0) {
        throw new Error(`Alpaca returned no bars for ${symbol}`);
      }
      return parseAlpacaBars(payload.bars).slice(-limit);
    },
  };
}
