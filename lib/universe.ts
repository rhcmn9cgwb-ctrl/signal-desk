import type { SymbolMeta } from "@/lib/types";

/**
 * Demo universe: liquid US large/mid caps across sectors.
 * The demo feed uses the profiles below to produce distinct, realistic
 * technical regimes so both watchlists are populated in demo mode.
 * Replace or extend this list to cover your own US universe; live
 * providers resolve names from the symbol itself.
 */
export const UNIVERSE: SymbolMeta[] = [
  {
    symbol: "NVDA",
    name: "NVIDIA Corp.",
    sector: "Semiconductors",
    exchange: "NASDAQ",
    basePrice: 183.42,
    demoProfile: "breakout",
    description: "Accelerated computing and AI data-center GPUs.",
  },
  {
    symbol: "AAPL",
    name: "Apple Inc.",
    sector: "Technology",
    exchange: "NASDAQ",
    basePrice: 271.16,
    demoProfile: "pullback",
    description: "Consumer hardware, services and silicon design.",
  },
  {
    symbol: "MSFT",
    name: "Microsoft Corp.",
    sector: "Software",
    exchange: "NASDAQ",
    basePrice: 512.88,
    demoProfile: "uptrend",
    description: "Cloud infrastructure, productivity and AI platforms.",
  },
  {
    symbol: "META",
    name: "Meta Platforms Inc.",
    sector: "Communication",
    exchange: "NASDAQ",
    basePrice: 748.34,
    demoProfile: "distribution",
    description: "Social platforms and advertising at scale.",
  },
  {
    symbol: "AMZN",
    name: "Amazon.com Inc.",
    sector: "Consumer Discretionary",
    exchange: "NASDAQ",
    basePrice: 247.92,
    demoProfile: "pullback",
    description: "E-commerce, logistics and AWS cloud.",
  },
  {
    symbol: "GOOGL",
    name: "Alphabet Inc. Class A",
    sector: "Communication",
    exchange: "NASDAQ",
    basePrice: 318.27,
    demoProfile: "breakdown",
    description: "Search, advertising, cloud and AI research.",
  },
  {
    symbol: "TSLA",
    name: "Tesla Inc.",
    sector: "Automotive",
    exchange: "NASDAQ",
    basePrice: 401.55,
    demoProfile: "downtrend",
    description: "Electric vehicles, energy storage and autonomy.",
  },
  {
    symbol: "AMD",
    name: "Advanced Micro Devices",
    sector: "Semiconductors",
    exchange: "NASDAQ",
    basePrice: 214.73,
    demoProfile: "distribution",
    description: "CPUs, GPUs and adaptive computing.",
  },
  {
    symbol: "PLTR",
    name: "Palantir Technologies",
    sector: "Software",
    exchange: "NASDAQ",
    basePrice: 176.48,
    demoProfile: "breakout",
    description: "Data analytics and AI decision platforms.",
  },
  {
    symbol: "AVGO",
    name: "Broadcom Inc.",
    sector: "Semiconductors",
    exchange: "NASDAQ",
    basePrice: 372.61,
    demoProfile: "uptrend",
    description: "Networking, broadband and custom AI silicon.",
  },
  {
    symbol: "NFLX",
    name: "Netflix Inc.",
    sector: "Communication",
    exchange: "NASDAQ",
    basePrice: 118.64,
    demoProfile: "oversold",
    description: "Streaming entertainment and advertising tier.",
  },
  {
    symbol: "COIN",
    name: "Coinbase Global Inc.",
    sector: "Financials",
    exchange: "NASDAQ",
    basePrice: 311.28,
    demoProfile: "oversold",
    description: "Crypto exchange and custody infrastructure.",
  },
  {
    symbol: "SOFI",
    name: "SoFi Technologies",
    sector: "Financials",
    exchange: "NASDAQ",
    basePrice: 27.86,
    demoProfile: "range",
    description: "Digital consumer banking and lending.",
  },
  {
    symbol: "INTC",
    name: "Intel Corp.",
    sector: "Semiconductors",
    exchange: "NASDAQ",
    basePrice: 42.18,
    demoProfile: "breakdown",
    description: "Client and data-center processors, foundry build-out.",
  },
  {
    symbol: "MU",
    name: "Micron Technology",
    sector: "Semiconductors",
    exchange: "NASDAQ",
    basePrice: 238.52,
    demoProfile: "overbought",
    description: "DRAM and NAND memory for AI and consumer devices.",
  },
  {
    symbol: "SMCI",
    name: "Super Micro Computer",
    sector: "Technology",
    exchange: "NASDAQ",
    basePrice: 48.72,
    demoProfile: "downtrend",
    description: "Server and rack-scale AI infrastructure.",
  },
];

export const UNIVERSE_BY_SYMBOL: Record<string, SymbolMeta> = Object.fromEntries(
  UNIVERSE.map((item) => [item.symbol, item]),
);

export const BENCHMARKS: SymbolMeta[] = [
  {
    symbol: "SPY",
    name: "SPDR S&P 500 ETF Trust",
    sector: "Index ETF",
    exchange: "NYSE",
    basePrice: 688.4,
    demoProfile: "uptrend",
    description: "S&P 500 benchmark ETF.",
  },
  {
    symbol: "QQQ",
    name: "Invesco QQQ Trust",
    sector: "Index ETF",
    exchange: "NASDAQ",
    basePrice: 612.18,
    demoProfile: "uptrend",
    description: "Nasdaq-100 benchmark ETF.",
  },
  {
    symbol: "VIX",
    name: "CBOE Volatility Index",
    sector: "Volatility",
    exchange: "NYSE",
    basePrice: 16.42,
    demoProfile: "range",
    description: "30-day implied volatility of the S&P 500.",
  },
];

/** Benchmark used for relative-strength scoring. */
export const RELATIVE_BENCHMARK = "SPY";

/**
 * The watchlist is split across several API calls. One Cloudflare Worker
 * invocation may only make a small number of outbound requests, and a full
 * scan needs one bar series per symbol.
 */
export const WATCHLIST_PART_SIZE = 5;
export const WATCHLIST_PARTS = Math.max(1, Math.ceil(UNIVERSE.length / WATCHLIST_PART_SIZE));

/** Watchlist slice index, clamped to the existing range (bad input becomes 0). */
export function watchlistPart(value: string | null): number {
  const parsed = Number(value ?? 0);
  if (!Number.isFinite(parsed)) return 0;
  return Math.min(Math.max(Math.trunc(parsed), 0), WATCHLIST_PARTS - 1);
}

/** Universe rows of one watchlist slice. */
export function watchlistSlice(part: number): SymbolMeta[] {
  return UNIVERSE.slice(part * WATCHLIST_PART_SIZE, (part + 1) * WATCHLIST_PART_SIZE);
}

export function resolveSymbolMeta(symbol: string): SymbolMeta | null {
  const clean = symbol.trim().toUpperCase();
  const direct = UNIVERSE_BY_SYMBOL[clean] ?? BENCHMARKS.find((b) => b.symbol === clean);
  if (direct) return direct;
  if (!/^[A-Z][A-Z.\-]{0,6}$/.test(clean)) return null;
  // Unknown but syntactically valid ticker: allow live lookups, demo fallback.
  return {
    symbol: clean,
    name: clean,
    sector: "Unclassified",
    exchange: "NASDAQ",
    basePrice: 100,
    demoProfile: "range",
    description: "Custom ticker from the search bar.",
  };
}
