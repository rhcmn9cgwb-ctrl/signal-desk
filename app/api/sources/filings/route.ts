import { NextResponse } from "next/server";
import { getSources } from "@/services/sourcesAggregator";
import { parseSymbol } from "@/lib/apiParams";

export const dynamic = "force-dynamic";

/** GET /api/sources/filings?symbol=NVDA - SEC filings only. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const symbol = parseSymbol(url.searchParams.get("symbol")) ?? "NVDA";
  try {
    const sources = await getSources(symbol, 30);
    return NextResponse.json(
      {
        ...sources,
        items: sources.items.filter((item) => item.category === "filings"),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return NextResponse.json(
      {
        error: "filings_unavailable",
        message: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 502 },
    );
  }
}
