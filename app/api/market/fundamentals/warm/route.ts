/**
 * POST /api/market/fundamentals/warm?part=0
 * Fills the SEC EDGAR cache for one watchlist slice (at most five tickers).
 *
 * One call needs at most six SEC requests (CIK map + one company facts file
 * per ticker), below the platform limit of 18 outbound requests. Rows are
 * stored in the site's R2 bucket so every Worker isolate sees them.
 */
import { NextResponse } from "next/server";
import { fundamentalsStorage, warmFundamentals } from "@/services/fundamentals";
import { watchlistPart, watchlistSlice } from "@/lib/universe";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const url = new URL(request.url);
  const slice = watchlistSlice(watchlistPart(url.searchParams.get("part")));
  try {
    const result = await warmFundamentals(slice.map((meta) => meta.symbol));
    return NextResponse.json(
      { storage: fundamentalsStorage(), ...result },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return NextResponse.json(
      { error: "warm_failed", message: error instanceof Error ? error.message : "Unknown error" },
      { status: 502 },
    );
  }
}
