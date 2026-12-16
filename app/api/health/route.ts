import { NextResponse } from "next/server";
import { getProviderDescriptor } from "@/services/marketData";
import { getUsMarketStatus } from "@/services/marketStatus";
import { fundamentalsStorage } from "@/services/fundamentals";
import { isWorkersRuntime } from "@/lib/runtime";

export const dynamic = "force-dynamic";

/** GET /api/health - provider mode and key presence (never key values). */
export async function GET() {
  return NextResponse.json(
    {
      ok: true,
      service: "signal-desk",
      time: Date.now(),
      provider: getProviderDescriptor(),
      market: getUsMarketStatus(),
      keysConfigured: {
        polygon: Boolean(process.env.POLYGON_API_KEY),
        finnhub: Boolean(process.env.FINNHUB_API_KEY),
        alphavantage: Boolean(process.env.ALPHAVANTAGE_API_KEY),
      },
      runtime: isWorkersRuntime() ? "workers" : "node",
      fundamentalsCache: fundamentalsStorage(),
      engine: "technical-analysis-v1",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
