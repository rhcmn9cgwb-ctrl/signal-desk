/**
 * Fundamentals facade.
 *
 * Live rows come from SEC EDGAR. The static reference table is used only when
 * EDGAR fails, is labelled "reference", and never changes a score.
 *
 * Rows live in a memory map plus the R2 bucket bound to the deployed site, so
 * they survive across Worker isolates. The watchlist reads cached rows only;
 * after the first paint the browser asks /api/market/fundamentals/warm for one
 * slice at a time, so each invocation makes at most one CIK-map request plus
 * one company-facts request per ticker.
 */
import type { Fundamentals } from "@/lib/fundamentals";
import { getReferenceFundamentals } from "@/lib/fundamentals";
import {
  fundamentalsStorage,
  getFundamentals as getSecFundamentals,
  peekFundamentals,
  readFundamentalsEntry,
  refreshFundamentals,
} from "./sec";

export { fundamentalsStorage, peekFundamentals as peekCachedFundamentals };

/** Live SEC row, or the labelled reference fallback. */
export async function loadFundamentals(symbol: string, price: number): Promise<Fundamentals | null> {
  try {
    const live = await getSecFundamentals(symbol, price);
    if (live) return live;
  } catch {
    // EDGAR down or rate limited: fall through to the reference table.
  }
  return getReferenceFundamentals(symbol);
}

export interface FundamentalsWarmResult {
  /** Tickers fetched now and stored with live SEC data. */
  warmed: string[];
  /** Tickers with no usable SEC data; the empty result is cached as well. */
  empty: string[];
  /** Tickers that already had a fresh cache entry. */
  cached: string[];
  /** Tickers whose SEC request failed; nothing was cached, so a retry can help. */
  failed: string[];
}

/**
 * Fill the SEC cache for one watchlist slice. Two tickers are fetched at a
 * time to stay inside SEC's fair-access rate. Pass a slice, not the whole
 * universe: one CIK-map request plus one company-facts request per ticker has
 * to stay below the platform subrequest limit per invocation.
 */
export async function warmFundamentals(symbols: string[]): Promise<FundamentalsWarmResult> {
  const result: FundamentalsWarmResult = { warmed: [], empty: [], cached: [], failed: [] };
  const pending: string[] = [];
  for (const symbol of symbols) {
    const hit = await readFundamentalsEntry(symbol);
    if (hit) result.cached.push(symbol);
    else pending.push(symbol);
  }

  for (let i = 0; i < pending.length; i += 2) {
    const batch = pending.slice(i, i + 2);
    await Promise.all(
      batch.map(async (symbol) => {
        try {
          const row = await refreshFundamentals(symbol);
          if (row) result.warmed.push(symbol);
          else result.empty.push(symbol);
        } catch {
          result.failed.push(symbol);
        }
      }),
    );
  }
  return result;
}
