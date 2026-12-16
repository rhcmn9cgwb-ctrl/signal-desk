import { NextResponse } from "next/server";
import { analyzeSymbol } from "@/engine/analysis";
import { loadBenchmarkCandles, loadCandles, getProviderDescriptor } from "@/services/marketData";
import { getCatalyst } from "@/services/sourcesAggregator";
import { parseInterval, parseSymbol, parseWeights } from "@/lib/apiParams";
import { resolveSymbolMeta } from "@/lib/universe";
import { loadFundamentals } from "@/services/fundamentals";
import { getMacro } from "@/services/macro";

export const dynamic = "force-dynamic";

/** GET /api/market/detail?symbol=NVDA&interval=1D */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const symbol = parseSymbol(url.searchParams.get("symbol"));
  const meta = symbol ? resolveSymbolMeta(symbol) : null;
  if (!symbol || !meta) {
    return NextResponse.json({ error: "invalid_symbol" }, { status: 400 });
  }
  const interval = parseInterval(url.searchParams.get("interval"));
  const weights = parseWeights(url.searchParams.get("weights"));

  try {
    const [{ candles, source }, benchmark, catalyst, macro] = await Promise.all([
      loadCandles(symbol, interval, 260),
      loadBenchmarkCandles(interval),
      getCatalyst(symbol),
      getMacro().catch(() => null),
    ]);

    const price = candles[candles.length - 1]?.close ?? 0;
    const fundamentals = await loadFundamentals(symbol, price);

    const analysis = analyzeSymbol(
      { symbol, meta, candles, benchmarkCandles: benchmark, interval, catalyst, fundamentals, macro },
      { weights, minScore: 1 },
    );

    if (!analysis) {
      return NextResponse.json({ error: "not_enough_data" }, { status: 422 });
    }

    const base = getProviderDescriptor();
    const provider =
      base.mode === "live" && source !== "live"
        ? getProviderDescriptor({
            mode: "demo-fallback",
            detail: `${base.label} has no live bars for ${symbol} yet · demo rows shown`,
          })
        : base;

    return NextResponse.json(
      {
        symbol,
        interval,
        source,
        provider,
        meta,
        analysis,
        candles,
        catalyst,
        fundamentals,
        macro,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return NextResponse.json(
      {
        error: "detail_unavailable",
        message: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 502 },
    );
  }
}
