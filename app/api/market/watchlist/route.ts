/**
 * GET /api/market/watchlist?interval=1D&weights=...
 * Server-side aggregation of quotes + candles + engine + news catalyst.
 * The browser never calls a market vendor directly.
 */
import { NextResponse } from "next/server";
import type { SignalResult, WatchlistResponse } from "@/lib/types";
import { UNIVERSE, watchlistPart, watchlistSlice } from "@/lib/universe";
import { analyzeSymbol } from "@/engine/analysis";
import { loadCandles, loadIndexQuotes, getProviderDescriptor } from "@/services/marketData";
import { getUsMarketStatus } from "@/services/marketStatus";
import { peekCatalyst } from "@/services/sourcesAggregator";
import { peekCachedFundamentals } from "@/services/fundamentals";
import { getMacro } from "@/services/macro";
import { parseInterval, parseWeights } from "@/lib/apiParams";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const interval = parseInterval(url.searchParams.get("interval"));
    const weights = parseWeights(url.searchParams.get("weights"));

    // One Worker invocation may only make a few outbound calls, so the browser
    // asks for the scan in slices. Part 0 also carries the index tape.
    const part = watchlistPart(url.searchParams.get("part"));
    const slice = watchlistSlice(part);

    const [benchmark, macro] = await Promise.all([
      loadCandles("SPY", interval, 260),
      getMacro().catch(() => null),
    ]);
    const benchmarkCandles = benchmark.candles;
    const sources: string[] = [benchmark.source];

    // SEC rows are big and slow, and Workers cap subrequests per invocation:
    // the scan reads cached fundamentals only. The browser fills that cache in
    // the background (/api/market/fundamentals/warm) after the first paint.
    const results = await Promise.all(
      slice.map(async (meta): Promise<SignalResult | null> => {
        try {
          // News sentiment costs three requests per symbol, too much for one
          // invocation budget: the scan reuses whatever the detail panel cached.
          const loaded = await loadCandles(meta.symbol, interval, 260);
          const catalyst = peekCatalyst(meta.symbol);
          const { candles } = loaded;
          sources.push(loaded.source);
          const price = candles[candles.length - 1]?.close ?? 0;
          const fundamentals = await peekCachedFundamentals(meta.symbol, price);
          return analyzeSymbol(
            {
              symbol: meta.symbol,
              meta,
              candles,
              benchmarkCandles,
              interval,
              catalyst,
              fundamentals,
              macro,
            },
            { weights },
          );
        } catch {
          return null;
        }
      }),
    );

    const valid = results.filter((item): item is SignalResult => item !== null);
    const buys = valid.filter((item) => item.side === "buy").sort((a, b) => b.score - a.score);
    const sells = valid.filter((item) => item.side === "sell").sort((a, b) => b.score - a.score);
    const indices = part === 0 ? await loadIndexQuotes(interval) : [];

    // Report demo fallback as soon as one row is synthetic, so the badge stays honest.
    const base = getProviderDescriptor();
    const demoRows = sources.filter((source) => source !== "live").length;
    const provider =
      base.mode === "live" && demoRows > 0
        ? getProviderDescriptor({
            mode: "demo-fallback",
            detail: `${base.label} free-plan budget warming up · ${sources.length - demoRows}/${sources.length} symbols live, demo rows fill the gap`,
          })
        : base;

    const payload: WatchlistResponse = {
      interval,
      generatedAt: Date.now(),
      provider,
      market: getUsMarketStatus(),
      indices,
      macro,
      buys,
      sells,
      universeSize: UNIVERSE.length,
      disclaimer:
        "Analytical research tool. Signals are rule-based opinions on public data, not investment advice.",
    };

    return NextResponse.json(payload, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: "watchlist_unavailable",
        message: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 },
    );
  }
}
