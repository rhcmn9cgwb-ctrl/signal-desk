/**
 * SEC EDGAR fundamentals (no API key).
 *
 * Two official endpoints:
 *  - https://www.sec.gov/files/company_tickers.json  (ticker -> CIK, cached 24h)
 *  - https://data.sec.gov/api/xbrl/companyfacts/...  (reported XBRL values)
 *
 * Values are quarterly and annual figures as filed. Ratios (YoY growth, TTM
 * margins, P/E) are derived here. SEC asks for a descriptive User-Agent.
 *
 * Cache: memory map first, then the R2 bucket bound to the deployed site (the
 * same bucket Next uses for its incremental cache, under our own key prefix).
 * R2 is shared across Worker isolates, so a warm-up done by one request is
 * visible to the next watchlist scan. Local Node has no binding and keeps the
 * rows in memory only.
 */
import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { Fundamentals } from "@/lib/fundamentals";
import {
  FUNDAMENTALS_CACHE_TTL_MS,
  fundamentalHeadline,
  scoreFundamentals,
} from "@/lib/fundamentals";

const SEC_TIMEOUT_MS = 9000;
const CIK_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_PREFIX = "fundamentals-v1";

function userAgent(): string {
  return (
    process.env.SEC_USER_AGENT?.trim() ||
    "SignalDesk research dashboard contact@example.com"
  );
}

interface SecFact {
  start?: string;
  end: string;
  val: number;
  filed?: string;
  form?: string;
  fy?: number;
  fp?: string;
}

interface SecConcept {
  units?: Record<string, SecFact[]>;
}

export interface CompanyFacts {
  entityName?: string;
  facts?: Record<string, Record<string, SecConcept>>;
}

interface CikEntry {
  cik_str: number;
  ticker: string;
  title: string;
}

export interface FactsCacheEntry {
  value: Fundamentals | null;
  /** Shares outstanding, kept so market cap can follow the quote. */
  shares: number | null;
  /** Trailing dividend per share, kept so the yield can follow the quote. */
  dividendTtm?: number | null;
  expires: number;
}

interface CikCachePayload {
  expires: number;
  ciks: Record<string, number>;
}

const globalStore = globalThis as unknown as {
  __signalDeskCik?: { map: Map<string, number>; expires: number };
  __signalDeskSecFacts?: Map<string, FactsCacheEntry>;
  __signalDeskCikInflight?: Promise<Map<string, number>> | null;
};

function cikCache() {
  globalStore.__signalDeskCik ??= { map: new Map(), expires: 0 };
  return globalStore.__signalDeskCik;
}

function factsCache() {
  globalStore.__signalDeskSecFacts ??= new Map();
  return globalStore.__signalDeskSecFacts;
}

/**
 * R2 key for a cached SEC artifact. The prefix keeps these objects apart from
 * Next's incremental cache, which shares the same bucket in production.
 */
export function fundamentalsCacheKey(name: string): string {
  return `${CACHE_PREFIX}/${name}`;
}

interface R2ObjectLike {
  text(): Promise<string>;
}

interface R2BucketLike {
  get(key: string): Promise<R2ObjectLike | null>;
  put(key: string, value: string): Promise<unknown>;
}

/** Which shared store is available: R2 on the deployed site, memory locally. */
export function fundamentalsStorage(): "r2" | "memory" {
  return r2Bucket() ? "r2" : "memory";
}

/** Bound R2 bucket inside Cloudflare Workers; null in local Node. */
function r2Bucket(): R2BucketLike | null {
  try {
    const env = getCloudflareContext().env as unknown as { NEXT_INC_CACHE_R2_BUCKET?: unknown };
    const bucket = env.NEXT_INC_CACHE_R2_BUCKET;
    return bucket ? (bucket as R2BucketLike) : null;
  } catch {
    return null;
  }
}

async function r2Read<T>(key: string): Promise<T | null> {
  const bucket = r2Bucket();
  if (!bucket) return null;
  try {
    const object = await bucket.get(key);
    if (!object) return null;
    return JSON.parse(await object.text()) as T;
  } catch {
    return null;
  }
}

async function r2Write(key: string, value: unknown): Promise<void> {
  const bucket = r2Bucket();
  if (!bucket) return;
  try {
    await bucket.put(key, JSON.stringify(value));
  } catch {
    // R2 unavailable: the in-memory map of this isolate still works.
  }
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(SEC_TIMEOUT_MS),
    headers: {
      "User-Agent": userAgent(),
      Accept: "application/json",
    },
  });
  if (!res.ok) throw new Error(`EDGAR HTTP ${res.status}`);
  return (await res.json()) as T;
}

async function loadCikMap(): Promise<Map<string, number>> {
  const cache = cikCache();
  if (cache.map.size > 0 && cache.expires > Date.now()) return cache.map;
  // Two warm-up fetches start at the same time: share one CIK-map request.
  if (globalStore.__signalDeskCikInflight) return globalStore.__signalDeskCikInflight;

  const task = (async () => {
    const key = fundamentalsCacheKey("cik-map");
    const stored = await r2Read<CikCachePayload>(key);
    if (stored && typeof stored.expires === "number" && stored.expires > Date.now() && stored.ciks) {
      const map = new Map(Object.entries(stored.ciks));
      cache.map = map;
      cache.expires = stored.expires;
      return map;
    }
    const payload = await fetchJson<Record<string, CikEntry>>(
      "https://www.sec.gov/files/company_tickers.json",
    );
    const map = new Map<string, number>();
    for (const entry of Object.values(payload)) {
      if (entry?.ticker) map.set(entry.ticker.toUpperCase(), entry.cik_str);
    }
    cache.map = map;
    cache.expires = Date.now() + CIK_TTL_MS;
    await r2Write(
      key,
      { expires: cache.expires, ciks: Object.fromEntries(map) } satisfies CikCachePayload,
    );
    return map;
  })();
  globalStore.__signalDeskCikInflight = task;
  try {
    return await task;
  } finally {
    if (globalStore.__signalDeskCikInflight === task) globalStore.__signalDeskCikInflight = null;
  }
}

async function resolveCik(symbol: string): Promise<number | null> {
  const map = await loadCikMap();
  return map.get(symbol.trim().toUpperCase()) ?? null;
}

async function fetchCompanyFacts(cik: number): Promise<CompanyFacts> {
  const padded = String(cik).padStart(10, "0");
  return fetchJson<CompanyFacts>(`https://data.sec.gov/api/xbrl/companyfacts/CIK${padded}.json`);
}

// --- parsing ---------------------------------------------------------------

function daysBetween(startIso: string, endIso: string): number {
  const start = Date.parse(`${startIso}T00:00:00Z`);
  const end = Date.parse(`${endIso}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0;
  return Math.round((end - start) / 86_400_000);
}

/** One value per period end, newest filing wins. */
function dedupeByEnd(entries: SecFact[]): SecFact[] {
  const byEnd = new Map<string, SecFact>();
  for (const entry of entries) {
    if (typeof entry.val !== "number" || !entry.end) continue;
    const current = byEnd.get(entry.end);
    if (!current || (entry.filed ?? "") >= (current.filed ?? "")) byEnd.set(entry.end, entry);
  }
  return [...byEnd.values()].sort((a, b) => a.end.localeCompare(b.end));
}

function quarterlySeries(entries: SecFact[]): SecFact[] {
  return dedupeByEnd(
    entries.filter((entry) => entry.start && daysBetween(entry.start, entry.end) >= 70 && daysBetween(entry.start, entry.end) <= 100),
  );
}

function conceptEntries(facts: CompanyFacts, namespace: string, tags: string[], unit: string): SecFact[] {
  const bucket = facts.facts?.[namespace];
  if (!bucket) return [];
  for (const tag of tags) {
    const units = bucket[tag]?.units;
    const entries = units?.[unit];
    if (entries && entries.length > 0) return entries;
  }
  return [];
}

/** Newest quarterly series wins: old tags stop at the year a company changed reporting. */
function bestQuarterlySeries(
  facts: CompanyFacts,
  namespace: string,
  tags: string[],
  unit: string,
): SecFact[] {
  const candidates = tags
    .map((tag) => quarterlySeries(conceptEntries(facts, namespace, [tag], unit)))
    .filter((series) => series.length >= 4);
  if (candidates.length === 0) return [];
  candidates.sort((a, b) => {
    const endA = a[a.length - 1]?.end ?? "";
    const endB = b[b.length - 1]?.end ?? "";
    return endB.localeCompare(endA) || b.length - a.length;
  });
  return candidates[0];
}

function last4Sum(series: SecFact[]): number | null {
  if (series.length < 4) return null;
  const window = series.slice(-4);
  const total = window.reduce((sum, item) => sum + item.val, 0);
  return Number.isFinite(total) ? total : null;
}

function pctChange(previous: number | null, latest: number | null): number | null {
  if (previous === null || latest === null || previous === 0) return null;
  return ((latest - previous) / Math.abs(previous)) * 100;
}

function sameQuarterLastYear(series: SecFact[], latest: SecFact): SecFact | null {
  if (series.length < 2) return null;
  const latestEnd = Date.parse(`${latest.end}T00:00:00Z`);
  let best: SecFact | null = null;
  let bestGap = Infinity;
  for (const item of series) {
    if (item.end >= latest.end) continue;
    const gap = Math.abs((latestEnd - Date.parse(`${item.end}T00:00:00Z`)) / 86_400_000 - 365);
    if (gap < 45 && gap < bestGap) {
      bestGap = gap;
      best = item;
    }
  }
  return best;
}

function latestFiling(series: SecFact[]): { filedAt: string | null; end: string | null } {
  let filedAt: string | null = null;
  for (const item of series.slice(-4)) {
    if (item.filed && (!filedAt || item.filed > filedAt)) filedAt = item.filed;
  }
  return { filedAt, end: series[series.length - 1]?.end ?? null };
}

/**
 * Build a Fundamentals row from company facts. `price` is the last trade and is
 * only used for valuation ratios; the filing data itself is independent of it.
 */
export function extractFundamentals(
  symbol: string,
  facts: CompanyFacts,
  price: number,
  cik: number | null,
): Fundamentals | null {
  const revenueQuarters = bestQuarterlySeries(facts, "us-gaap", [
    "RevenueFromContractWithCustomerExcludingAssessedTax",
    "Revenues",
    "SalesRevenueNet",
  ], "USD");
  if (revenueQuarters.length < 4) return null;

  const epsQuarters = bestQuarterlySeries(facts, "us-gaap", ["EarningsPerShareDiluted", "EarningsPerShareBasic"], "USD/shares");
  const grossQuarters = bestQuarterlySeries(facts, "us-gaap", ["GrossProfit"], "USD");
  const netQuarters = bestQuarterlySeries(facts, "us-gaap", ["NetIncomeLoss"], "USD");
  const dividendQuarters = bestQuarterlySeries(facts, "us-gaap", ["CommonStockDividendsPerShareDeclared"], "USD/shares");
  const costQuarters = bestQuarterlySeries(facts, "us-gaap", ["CostOfRevenue", "CostOfGoodsAndServicesSold"], "USD");

  const shares = sharesOf(facts);

  const latest = revenueQuarters[revenueQuarters.length - 1];
  const priorYear = sameQuarterLastYear(revenueQuarters, latest);
  const revenueGrowthPct = pctChange(priorYear?.val ?? null, latest.val);

  const latestEps = epsQuarters[epsQuarters.length - 1] ?? null;
  const priorEps = latestEps ? sameQuarterLastYear(epsQuarters, latestEps) : null;
  const epsGrowthPct = pctChange(priorEps?.val ?? null, latestEps?.val ?? null);

  const revenueTtm = last4Sum(revenueQuarters);
  let grossTtm = last4Sum(grossQuarters);
  const netTtm = last4Sum(netQuarters);
  const costTtm = last4Sum(costQuarters);
  // Some filers report no GrossProfit line; derive it from revenue minus cost.
  if (grossTtm === null && revenueTtm !== null && costTtm !== null) {
    const revEnd = revenueQuarters[revenueQuarters.length - 1]?.end ?? "";
    const costEnd = costQuarters[costQuarters.length - 1]?.end ?? "";
    if (revEnd && costEnd && Math.abs(Date.parse(revEnd) - Date.parse(costEnd)) < 45 * 86_400_000) {
      grossTtm = revenueTtm - costTtm;
    }
  }
  const epsTtm = last4Sum(epsQuarters);
  const dividendTtm = last4Sum(dividendQuarters);

  const grossMarginPct =
    revenueTtm && grossTtm !== null ? (grossTtm / revenueTtm) * 100 : null;
  const netMarginPct = revenueTtm && netTtm !== null ? (netTtm / revenueTtm) * 100 : null;
  const pe = epsTtm && epsTtm > 0 && price > 0 ? price / epsTtm : null;
  const marketCapB = shares && price > 0 ? (shares * price) / 1e9 : null;
  const dividendYieldPct = dividendTtm !== null && price > 0 ? (dividendTtm / price) * 100 : null;

  const { filedAt, end } = latestFiling(revenueQuarters);

  const score = scoreFundamentals({
    revenueGrowthPct,
    epsGrowthPct,
    grossMarginPct,
    netMarginPct,
    pe,
  });

  const row: Omit<Fundamentals, "headline"> = {
    symbol: symbol.trim().toUpperCase(),
    marketCapB,
    pe,
    forwardPe: null,
    revenueGrowthPct,
    epsGrowthPct,
    grossMarginPct,
    netMarginPct,
    dividendYieldPct,
    beta: null,
    daysToEarnings: null,
    revenueTtmB: revenueTtm !== null ? revenueTtm / 1e9 : null,
    netIncomeTtmB: netTtm !== null ? netTtm / 1e9 : null,
    epsTtm,
    source: "SEC EDGAR",
    score,
    asOf: end,
    filedAt,
    filingUrl: cik ? `https://www.sec.gov/edgar/browse/?CIK=${cik}` : null,
  };

  return { ...row, headline: fundamentalHeadline(row) };
}

// --- facade ----------------------------------------------------------------

/** In-memory row first, then the shared R2 cache. Never calls EDGAR. */
export async function readFundamentalsEntry(symbol: string): Promise<FactsCacheEntry | null> {
  const upper = symbol.trim().toUpperCase();
  const cache = factsCache();
  const local = cache.get(upper);
  if (local && local.expires > Date.now()) return local;
  const remote = await r2Read<FactsCacheEntry>(
    fundamentalsCacheKey(`entry/${encodeURIComponent(upper)}`),
  );
  if (remote && typeof remote.expires === "number" && remote.expires > Date.now()) {
    cache.set(upper, remote);
    return remote;
  }
  if (local) cache.delete(upper);
  return null;
}

async function storeFundamentalsEntry(upper: string, entry: FactsCacheEntry): Promise<void> {
  factsCache().set(upper, entry);
  await r2Write(fundamentalsCacheKey(`entry/${encodeURIComponent(upper)}`), entry);
}

function trailingDividend(facts: CompanyFacts): number | null {
  const dividendQuarters = bestQuarterlySeries(
    facts,
    "us-gaap",
    ["CommonStockDividendsPerShareDeclared"],
    "USD/shares",
  );
  return last4Sum(dividendQuarters);
}

async function fetchAndStoreFundamentals(upper: string, price: number): Promise<Fundamentals | null> {
  const cik = await resolveCik(upper);
  if (!cik) {
    await storeFundamentalsEntry(upper, {
      value: null,
      shares: null,
      dividendTtm: null,
      expires: Date.now() + FUNDAMENTALS_CACHE_TTL_MS,
    });
    return null;
  }
  const facts = await fetchCompanyFacts(cik);
  const shares = sharesOf(facts);
  const dividendTtm = trailingDividend(facts);
  const value = extractFundamentals(upper, facts, price, cik);
  await storeFundamentalsEntry(upper, {
    value,
    shares,
    dividendTtm,
    expires: Date.now() + FUNDAMENTALS_CACHE_TTL_MS,
  });
  return value;
}

export async function getFundamentals(symbol: string, price: number): Promise<Fundamentals | null> {
  const upper = symbol.trim().toUpperCase();
  const hit = await readFundamentalsEntry(upper);
  if (hit) return hit.value ? rebuildForPrice(hit.value, hit.shares, hit.dividendTtm ?? null, price) : null;
  return fetchAndStoreFundamentals(upper, price);
}

/** Always fetch fresh SEC facts and overwrite the cache (warm-up path). */
export async function refreshFundamentals(symbol: string): Promise<Fundamentals | null> {
  return fetchAndStoreFundamentals(symbol.trim().toUpperCase(), 0);
}

/**
 * Cached-only variant for the watchlist: reads the in-memory map and the shared
 * R2 cache, never the network. Returns null until a warm-up stored the row.
 */
export async function peekFundamentals(symbol: string, price: number): Promise<Fundamentals | null> {
  const hit = await readFundamentalsEntry(symbol);
  if (!hit || !hit.value) return null;
  return rebuildForPrice(hit.value, hit.shares, hit.dividendTtm ?? null, price);
}

function sharesOf(facts: CompanyFacts): number | null {
  const candidates = [
    conceptEntries(facts, "dei", ["EntityCommonStockSharesOutstanding"], "shares"),
    conceptEntries(facts, "us-gaap", ["CommonStockSharesOutstanding"], "shares"),
    conceptEntries(facts, "us-gaap", ["WeightedAverageNumberOfDilutedSharesOutstanding"], "shares"),
  ];
  for (const entries of candidates) {
    const series = dedupeByEnd(entries);
    const latest = series[series.length - 1]?.val;
    if (latest && latest > 0) return latest;
  }
  return null;
}

/** Price changes between cache fills; valuation ratios must follow the quote. */
function rebuildForPrice(
  stored: Fundamentals,
  shares: number | null,
  dividendTtm: number | null,
  price: number,
): Fundamentals {
  if (!Number.isFinite(price) || price <= 0) return stored;
  const epsTtm = stored.epsTtm;
  const pe = epsTtm && epsTtm > 0 ? price / epsTtm : null;
  const marketCapB = shares ? (shares * price) / 1e9 : stored.marketCapB;
  const dividendYieldPct =
    dividendTtm !== null && price > 0 ? (dividendTtm / price) * 100 : stored.dividendYieldPct;
  const row: Omit<Fundamentals, "headline"> = {
    ...stored,
    pe,
    marketCapB,
    dividendYieldPct,
    score: scoreFundamentals({
      revenueGrowthPct: stored.revenueGrowthPct,
      epsGrowthPct: stored.epsGrowthPct,
      grossMarginPct: stored.grossMarginPct,
      netMarginPct: stored.netMarginPct,
      pe,
    }),
  };
  return { ...row, headline: fundamentalHeadline(row) };
}
