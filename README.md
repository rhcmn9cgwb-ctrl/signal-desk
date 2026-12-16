# Signal Desk — US Equity Buy / Sell Watchlist

A TradingView-style research dashboard for US equities. It scans a US universe,
scores four professional strategy rule-sets on both sides (buy / sell), and shows
each idea with entry zone, invalidation stop, TP1/TP2, reward-to-risk, the rules
that fired and live news sources.

> Analytical research tool. All levels and scores are rule-based opinions on
> public data. **Not investment advice.**

## Stack

- Next.js 16 (App Router) + TypeScript + Tailwind CSS
- `lightweight-charts` (TradingView open source) for the signal overlay chart
- Official TradingView Advanced Chart embed for the full chart experience
- Server-side API routes as the only path to market/news vendors (no CORS, keys never in the browser)

## Run locally

```bash
npm install
cp .env.example .env.local   # optional: add API keys
npm run dev                  # http://localhost:3000
```

Quality gates:

```bash
npm run typecheck
npm run lint
npm run build
npm run test:engine
```

Without any key the app uses a **keyless public feed** (Yahoo Finance chart
endpoint), so the dashboard shows real prices right away. It is an unofficial
endpoint without SLA — fine for a private test run, not for a public site. Add a
vendor key and it takes priority automatically. `MARKET_DATA_PROVIDER=demo` or
`FORCE_DEMO_MODE=true` gives the deterministic synthetic stream instead. If a
feed call fails, the app keeps the last real bars and shows `DEMO FALLBACK` only
when no real bars exist yet.

Every live feed shows its **source and freshness** in the header, the disclaimer
strip, the detail footer and the settings dialog, together with the plan limits
(e.g. "Alpaca · Real-time (IEX venue)").

## Data & architecture

```
app/
  api/market/watchlist | candles | detail | indices     server-side market proxy
  api/market/fundamentals/warm                          background SEC cache fill
  api/sources/news | filings                            news / SEC proxy
  api/health                                            provider + key status
services/
  marketData/            provider adapters (Alpaca, Twelve Data, Tiingo,
                         Polygon, Finnhub, Alpha Vantage, keyless public
                         feed, demo)
  sourcesAggregator/     Yahoo Finance RSS, Stocktwits, Finnhub (optional),
                         SEC EDGAR Atom filings, demo fallback
  fundamentals/          SEC EDGAR company facts -> growth, margins, P/E, score
  macro/                 10Y (FRED -> Treasury) + monthly CPI
                         (FRED -> GitHub BLS mirror -> World Bank) + VIX -> macro score
  marketStatus.ts        US session state in America/New_York
engine/
  technicalAnalysis/     indicators, patterns, levels, trade setup
  strategies/            weighted rule-sets and composite 0-100 scoring
components/
  charts/TradingViewWidget.tsx    official embed
  charts/SignalOverlayChart.tsx   entry / stop / TP lines + pattern markers
```

### Hybrid chart design

TradingView's iframe widget does not accept arbitrary external price lines.
Signal Desk therefore pairs two views:

1. **TradingView chart** — full toolset, synced symbol/interval/theme.
2. **Signal overlay** — `lightweight-charts` with engine-calculated entry zone,
   stop, TP1/TP2, nearest support/resistance and pattern markers.

The trade-setup card sits above both with the exact prices and R:R.

### Switching to live data

Set these server-side variables (`.env.local` in development, host env in production):

| Variable | Purpose |
| --- | --- |
| `MARKET_DATA_PROVIDER` | `alpaca`, `twelvedata`, `tiingo`, `polygon`, `finnhub`, `alphavantage`, `public`, `demo`. Empty = free keyed adapters first, then the keyless public feed |
| `ALPACA_API_KEY_ID` + `ALPACA_API_SECRET_KEY` | Alpaca bars (free Basic: IEX only) |
| `ALPACA_FEED` | `iex` (default, free) or `sip` (paid plan) |
| `TWELVEDATA_API_KEY` | Twelve Data time_series |
| `TIINGO_API_TOKEN` | Tiingo daily/intraday prices |
| `SEC_USER_AGENT` | Contact string for SEC EDGAR requests (no key needed) |
| `POLYGON_API_KEY` | Polygon aggregates |
| `FINNHUB_API_KEY` | Finnhub candles + company news |
| `ALPHAVANTAGE_API_KEY` | Alpha Vantage intraday/daily/weekly |
| `FORCE_DEMO_MODE` | `true` keeps demo data even with keys |
| `MARKET_CACHE_TTL` / `NEWS_CACHE_TTL` | server cache seconds |

Free-tier reality check (all are personal or internal use only; a public,
commercial site needs the vendor's business/redistribution licence):

| Adapter | Free limits | Freshness |
| --- | --- | --- |
| Public feed (no key) | Unofficial, no published limit | Real bars, may be delayed ~15 min. Private testing only |
| Alpaca | 200 calls/min, 30 streaming symbols | Real-time IEX venue only; REST history lags 15 min |
| Twelve Data | 8 credits/min, 800/day | Real-time from venues without exchange licence (~5% of volume) |
| Tiingo | 50 requests/hour, 500 symbols/month | Real-time derived price from several venues |

One watchlist refresh loads 16 stocks plus 3 index symbols, so it needs 19 vendor
calls. The app reads the vendor limits from each adapter's `meta.limits` and sets
the cache TTL and the browser poll interval from them, with `MARKET_CACHE_TTL` as
a floor:

| Adapter | Calls per refresh | Resulting refresh |
| --- | --- | --- |
| Alpaca (200/min) | 19 | 45 s floor |
| Twelve Data (8/min, 800/day) | 19 | ~9 min |
| Tiingo (50/h, 1,000/day) | 19 | ~23 min |
| Polygon Basic (5/min) | 19 | ~4 min |
| Alpha Vantage (25/day) | 19 | ~5 h |

A rolling `RateGuard` in `services/marketData/rateLimits.ts` counts the calls and
serves cached bars when the next request would break the plan. The same guard
keeps the last good live bars for 30 s after a vendor error, so a single 429 or
401 no longer switches the whole watchlist to demo data. The settings dialog
shows the active refresh interval and the cache TTL.

Twelve Data free is the tightest case: one refresh needs 19 credits but the plan
allows 8 per minute, so the first scan fills over about three minutes and the
badge stays on `DEMO FALLBACK` until every row is live. After that the watchlist
runs live at the nine-minute rhythm above.

If the vendor call fails even with cached bars available, the app keeps the real
bars and marks them as cached instead of switching to synthetic prices.

Providers implement `getCandles()` and expose `meta` in
`services/marketData/types.ts`. Add a new adapter there and register it in
`services/marketData/index.ts`.

### Fundamentals (no key)

`services/fundamentals/sec.ts` reads the official SEC EDGAR company facts:
revenue, diluted EPS, gross profit, net income, share count and declared
dividends. It derives year-over-year revenue and EPS growth, trailing-twelve-
month margins, P/E and market cap, then scores the row from -100 to 100.

- The detail view adds at most **±5 points** to the technical score, in the
direction of the chosen side: good fundamentals raise a buy and lower a sell.
- Values refresh every 8 hours and when a new filing appears; the panel shows the
  fiscal period and filing date, plus a link to the SEC filing index.
- The watchlist scan reads cached rows only, so it never waits for EDGAR. When
  rows still lack fundamentals, the page calls `/api/market/fundamentals/warm`
  once per watchlist slice (at most five tickers, two fetched at a time) after
  the first paint. One call needs at most six SEC requests (CIK map + one
  company facts file per ticker), well below the platform limit of 18
  subrequests per invocation. Rows, including empty results, are kept in
  memory and in the site's R2 bucket for 8 hours, so every Worker isolate sees
  them (local Node keeps them in memory only). When warm-up reports new rows,
  the page refreshes the list once so the scores include the fundamentals.
  Failed slices are retried on a later poll, but not sooner than one minute
  later; rows that lose their 8-hour cache while the tab stays open are warmed
  again the same way. `/api/health` and the warm response report
  `fundamentalsCache` / `storage` as `r2`, or `memory` when no bucket is bound.
- If EDGAR is unreachable, the panel falls back to the labelled reference table
  and the score uses price data only.
- Set `SEC_USER_AGENT` to your own contact string; the SEC asks for it.

### Macro backdrop (no key)

`services/macro/index.ts` reads three free series and turns them into one
context score:

- **10-year Treasury yield** — FRED `DGS10`, plus the change over one month.
  Cloudflare Workers cannot reach FRED, so there the service reads the official
  US Treasury daily yield curve instead.
- **US inflation (monthly)** — headline CPI-U (not seasonally adjusted), year
  over year, plus the trend against the previous available month. On Workers
  the service reads the BLS series mirrored by the `datasets/cpi-us` GitHub
  repository; locally it prefers FRED and falls back to that mirror. A reading
  older than six months is rejected, so a stalled mirror cannot pass as current
  data. The World Bank annual rate (year shown in the UI) is the last resort.
- **VIX regime** — the active market feed, with the 20-day change.

Year-over-year is matched by calendar month, so a missed release (for example
October 2025) does not shift the base month. `lib/runtime.ts` detects the
Workers runtime so the service skips the unreachable FRED host there.

Rising yields, high or rising inflation and a stressed VIX lower the score.
The score moves every signal by at most **±3 points**: negative for buy setups,
positive for sell setups. The dashboard shows 10Y, the monthly CPI with its
reference month, VIX, the regime (risk-on / neutral / risk-off), the current
effect, and the active sources in the tooltip; the detail panel adds a line
with the exact numbers. Series refresh every six hours.

### Adding sources

`services/sourcesAggregator/index.ts` merges Yahoo Finance RSS headlines,
Stocktwits posts, optional Finnhub news and SEC EDGAR filings. Return
`NewsItem[]` from a new loader and add it to `getSources()`; the Sources tab,
sentiment summary and strategy-4 catalyst input update automatically. X/Twitter
has no free read API, so the app uses Stocktwits for trader sentiment instead.

### Languages

The interface is German by default. The `EN` button in the top bar switches to
English and back; the choice is stored in `localStorage`, so it survives a
reload. Engine sentences (setup labels, rules, thesis, risks) are translated on
the client, and provider freshness labels are mapped too. `DE` switches back.

### Universe

`lib/universe.ts` holds the demo universe (ticker, name, sector, exchange, demo
regime). Replace it with your own US watchlist; live providers resolve candles by
ticker, so any valid NYSE/NASDAQ symbol works via `/api/market/detail?symbol=XYZ`.

## Engine notes

- Indicators: EMA/SMA 20/50/200, RSI(14), MACD(12,26,9), Bollinger(20,2), ATR(14), VWAP, RVOL.
- Patterns: 20-bar range breakout/breakdown, EMA reclaim/loss, RSI divergence,
  engulfing/hammer/shooting star, volatility compression, overextension,
  swing-based support/resistance clusters and HH/HL/LH/LL structure.
- Strategies: trend pullback, breakout + volume, mean reversion / exhaustion,
  relative strength vs SPY + news catalyst. Weights are adjustable in the UI.
- `npm run test:engine` checks indicator math, pattern detection, trade-setup
  invariants (stop < entry < TP for longs, mirrored for shorts) and the demo
  feed determinism across all five timeframes.
