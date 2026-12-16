import type { Candle, Interval } from "@/lib/types";
import { normalizeCandles } from "@/services/marketData/types";
import type { MarketDataProvider } from "@/services/marketData/types";

type AvSeries = Record<string, Record<string, string>>;

function parseSeries(series: AvSeries, aggregate = 1): Candle[] {
  const rows = Object.entries(series)
    .map(([date, values]) => ({
      time: Math.floor(new Date(`${date.replace(" ", "T")}Z`).getTime() / 1000),
      open: Number(values["1. open"]),
      high: Number(values["2. high"]),
      low: Number(values["3. low"]),
      close: Number(values["4. close"]),
      volume: Number(values["5. volume"] ?? values["6. volume"] ?? 0),
    }))
    .filter((row) => Number.isFinite(row.time) && Number.isFinite(row.close))
    .sort((a, b) => a.time - b.time);

  if (aggregate <= 1) return rows;

  const grouped: Candle[] = [];
  for (let i = 0; i < rows.length; i += aggregate) {
    const chunk = rows.slice(i, i + aggregate);
    if (chunk.length === 0) continue;
    grouped.push({
      time: chunk[0].time,
      open: chunk[0].open,
      high: Math.max(...chunk.map((c) => c.high)),
      low: Math.min(...chunk.map((c) => c.low)),
      close: chunk[chunk.length - 1].close,
      volume: chunk.reduce((sum, c) => sum + c.volume, 0),
    });
  }
  return grouped;
}

export function createAlphaVantageProvider(apiKey: string): MarketDataProvider {
  return {
    id: "alphavantage",
    label: "Alpha Vantage",
    live: true,
    meta: {
      source: "Alpha Vantage",
      delay: "15 min delayed (paid plans)",
      coverage:
        "Free key: 25 requests/day. Premium 75: 75 requests/min, no daily limit, 15-min delay.",
      limits: { perDay: 25 },
    },
    async getCandles(symbol: string, interval: Interval, limit: number): Promise<Candle[]> {
      const base = "https://www.alphavantage.co/query?";
      let url: string;
      let key: string;
      let aggregate = 1;
      switch (interval) {
        case "15m":
          url = `${base}function=TIME_SERIES_INTRADAY&symbol=${symbol}&interval=15min&outputsize=full`;
          key = "Time Series (15min)";
          break;
        case "1h":
          url = `${base}function=TIME_SERIES_INTRADAY&symbol=${symbol}&interval=60min&outputsize=full`;
          key = "Time Series (60min)";
          break;
        case "4h":
          url = `${base}function=TIME_SERIES_INTRADAY&symbol=${symbol}&interval=60min&outputsize=full`;
          key = "Time Series (60min)";
          aggregate = 4;
          break;
        case "1D":
          url = `${base}function=TIME_SERIES_DAILY&symbol=${symbol}&outputsize=full`;
          key = "Time Series (Daily)";
          break;
        default:
          url = `${base}function=TIME_SERIES_WEEKLY&symbol=${symbol}`;
          key = "Weekly Time Series";
          break;
      }
      const res = await fetch(`${url}&apikey=${encodeURIComponent(apiKey)}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`Alpha Vantage HTTP ${res.status}`);
      const payload = (await res.json()) as Record<string, unknown>;
      const series = payload[key] as AvSeries | undefined;
      if (!series) {
        const note = payload["Note"] ?? payload["Information"] ?? payload["Error Message"];
        throw new Error(`Alpha Vantage: ${typeof note === "string" ? note : "no series"}`);
      }
      return normalizeCandles(parseSeries(series, aggregate)).slice(-limit);
    },
  };
}
