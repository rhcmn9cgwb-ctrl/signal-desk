import { NextResponse } from "next/server";
import { loadIndexQuotes, getProviderDescriptor } from "@/services/marketData";
import { getUsMarketStatus } from "@/services/marketStatus";
import { parseInterval } from "@/lib/apiParams";

export const dynamic = "force-dynamic";

/** GET /api/market/indices?interval=1D - SPY / QQQ / VIX tape for the top bar. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const interval = parseInterval(url.searchParams.get("interval"));
  try {
    const indices = await loadIndexQuotes(interval);
    return NextResponse.json(
      {
        interval,
        indices,
        market: getUsMarketStatus(),
        provider: getProviderDescriptor(),
        generatedAt: Date.now(),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return NextResponse.json(
      {
        error: "indices_unavailable",
        message: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 502 },
    );
  }
}
