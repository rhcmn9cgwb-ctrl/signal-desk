import { NextResponse } from "next/server";
import { getSources } from "@/services/sourcesAggregator";
import { parseLimit, parseSymbol } from "@/lib/apiParams";

export const dynamic = "force-dynamic";

/** GET /api/sources/news?symbol=NVDA&limit=12 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const symbol = parseSymbol(url.searchParams.get("symbol")) ?? "NVDA";
  const limit = parseLimit(url.searchParams.get("limit"), 12, 30);
  try {
    const sources = await getSources(symbol, limit);
    return NextResponse.json(sources, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json(
      {
        error: "sources_unavailable",
        message: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 502 },
    );
  }
}
