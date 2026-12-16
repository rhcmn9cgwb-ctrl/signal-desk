import { NextResponse } from "next/server";
import { loadCandles, getProviderDescriptor } from "@/services/marketData";
import { parseInterval, parseLimit, parseSymbol } from "@/lib/apiParams";
import { resolveSymbolMeta } from "@/lib/universe";

export const dynamic = "force-dynamic";

/** GET /api/market/candles?symbol=NVDA&interval=1D&limit=260 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const symbol = parseSymbol(url.searchParams.get("symbol"));
  if (!symbol) {
    return NextResponse.json({ error: "invalid_symbol" }, { status: 400 });
  }
  const interval = parseInterval(url.searchParams.get("interval"));
  const limit = parseLimit(url.searchParams.get("limit"), 260, 500);

  try {
    const { candles, source } = await loadCandles(symbol, interval, limit);
    return NextResponse.json(
      {
        symbol,
        interval,
        meta: resolveSymbolMeta(symbol),
        source,
        provider: getProviderDescriptor(),
        candles,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return NextResponse.json(
      {
        error: "candles_unavailable",
        message: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 502 },
    );
  }
}
