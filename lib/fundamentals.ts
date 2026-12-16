/**
 * Fundamental snapshot types and scoring.
 *
 * Live values come from SEC EDGAR company facts (no key, official filings).
 * The static reference table is only a fallback when EDGAR is unreachable; it
 * is labelled as such and never changes the signal score.
 */

/** SEC rows stay cached for eight hours. */
export const FUNDAMENTALS_CACHE_TTL_MS = 8 * 60 * 60 * 1000;

export type FundamentalSource = "SEC EDGAR" | "reference";

export interface Fundamentals {
  symbol: string;
  /** USD billions; null when shares outstanding are not reported. */
  marketCapB: number | null;
  pe: number | null;
  forwardPe: number | null;
  revenueGrowthPct: number | null;
  epsGrowthPct: number | null;
  grossMarginPct: number | null;
  netMarginPct: number | null;
  dividendYieldPct: number | null;
  beta: number | null;
  daysToEarnings: number | null;
  revenueTtmB: number | null;
  netIncomeTtmB: number | null;
  epsTtm: number | null;
  source: FundamentalSource;
  /** -100..100. Null for the reference fallback. */
  score: number | null;
  /** One line for the UI. */
  headline: string;
  /** Fiscal period end of the latest quarter, ISO date. */
  asOf: string | null;
  /** Filing date of the latest report used, ISO date. */
  filedAt: string | null;
  filingUrl: string | null;
}

/** Fundamentals move the signal by at most ±5 points. */
export function fundamentalAdjustment(score: number | null): number {
  if (score === null) return 0;
  return Math.max(-5, Math.min(5, Math.round(score / 20)));
}

interface ScoreInput {
  revenueGrowthPct: number | null;
  epsGrowthPct: number | null;
  grossMarginPct: number | null;
  netMarginPct: number | null;
  pe: number | null;
}

/** Growth first, then profitability, then valuation. Clamped to -100..100. */
export function scoreFundamentals(input: ScoreInput): number {
  let score = 0;
  const rev = input.revenueGrowthPct;
  if (rev !== null) {
    if (rev >= 25) score += 30;
    else if (rev >= 10) score += 22;
    else if (rev >= 3) score += 10;
    else if (rev >= 0) score += 2;
    else if (rev >= -10) score -= 12;
    else score -= 26;
  }
  const eps = input.epsGrowthPct;
  if (eps !== null) {
    if (eps >= 25) score += 30;
    else if (eps >= 10) score += 22;
    else if (eps > 0) score += 10;
    else if (eps >= -10) score -= 10;
    else score -= 26;
  }
  const gm = input.grossMarginPct;
  if (gm !== null) {
    if (gm >= 60) score += 15;
    else if (gm >= 35) score += 8;
    else if (gm < 15) score -= 10;
  }
  const nm = input.netMarginPct;
  if (nm !== null) {
    if (nm >= 20) score += 10;
    else if (nm < 0) score -= 15;
  }
  const pe = input.pe;
  if (pe !== null) {
    if (pe <= 0) score -= 10;
    else if (pe <= 22) score += 10;
    else if (pe <= 40) score += 3;
    else if (pe > 70) score -= 10;
  }
  return Math.max(-100, Math.min(100, Math.round(score)));
}

function pct(value: number | null, digits = 1): string {
  if (value === null) return "n/a";
  return `${value > 0 ? "+" : ""}${value.toFixed(digits)}%`;
}

export function fundamentalHeadline(row: Omit<Fundamentals, "headline">): string {
  if (row.revenueGrowthPct === null && row.epsGrowthPct === null) {
    return "No SEC quarterly data found for this ticker.";
  }
  return [
    `Revenue ${pct(row.revenueGrowthPct)} YoY`,
    `EPS ${pct(row.epsGrowthPct)}`,
    row.grossMarginPct !== null ? `gross margin ${row.grossMarginPct.toFixed(1)}%` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

// --- reference fallback ----------------------------------------------------
// Illustrative values for the sample tickers. Never used for scoring.

type ReferenceRow = {
  marketCapB: number;
  pe: number | null;
  forwardPe: number | null;
  revenueGrowthPct: number;
  epsGrowthPct: number;
  grossMarginPct: number;
  dividendYieldPct: number;
  beta: number;
  daysToEarnings: number;
};

const REFERENCE: Record<string, ReferenceRow> = {
  NVDA: { marketCapB: 4480, pe: 39.4, forwardPe: 28.2, revenueGrowthPct: 58.4, epsGrowthPct: 66.2, grossMarginPct: 74.9, dividendYieldPct: 0.03, beta: 1.72, daysToEarnings: 68 },
  AAPL: { marketCapB: 4020, pe: 34.8, forwardPe: 29.1, revenueGrowthPct: 8.1, epsGrowthPct: 10.4, grossMarginPct: 46.9, dividendYieldPct: 0.42, beta: 1.14, daysToEarnings: 42 },
  MSFT: { marketCapB: 3810, pe: 35.6, forwardPe: 28.8, revenueGrowthPct: 16.2, epsGrowthPct: 18.9, grossMarginPct: 69.3, dividendYieldPct: 0.68, beta: 1.02, daysToEarnings: 54 },
  META: { marketCapB: 1890, pe: 27.1, forwardPe: 21.4, revenueGrowthPct: 19.6, epsGrowthPct: 24.1, grossMarginPct: 81.7, dividendYieldPct: 0.28, beta: 1.28, daysToEarnings: 47 },
  AMZN: { marketCapB: 2610, pe: 37.2, forwardPe: 29.6, revenueGrowthPct: 11.4, epsGrowthPct: 21.7, grossMarginPct: 48.8, dividendYieldPct: 0, beta: 1.21, daysToEarnings: 36 },
  GOOGL: { marketCapB: 3890, pe: 26.4, forwardPe: 22.8, revenueGrowthPct: 12.7, epsGrowthPct: 15.2, grossMarginPct: 58.1, dividendYieldPct: 0.24, beta: 1.03, daysToEarnings: 61 },
  TSLA: { marketCapB: 1290, pe: 214.6, forwardPe: 118.3, revenueGrowthPct: 3.1, epsGrowthPct: -22.4, grossMarginPct: 17.4, dividendYieldPct: 0, beta: 2.18, daysToEarnings: 33 },
  AMD: { marketCapB: 348, pe: 46.9, forwardPe: 31.2, revenueGrowthPct: 21.8, epsGrowthPct: 28.6, grossMarginPct: 54.3, dividendYieldPct: 0, beta: 1.88, daysToEarnings: 39 },
  PLTR: { marketCapB: 412, pe: 186.4, forwardPe: 112.7, revenueGrowthPct: 34.2, epsGrowthPct: 48.9, grossMarginPct: 80.2, dividendYieldPct: 0, beta: 2.04, daysToEarnings: 74 },
  AVGO: { marketCapB: 1740, pe: 62.8, forwardPe: 34.6, revenueGrowthPct: 27.4, epsGrowthPct: 31.8, grossMarginPct: 76.1, dividendYieldPct: 0.86, beta: 1.12, daysToEarnings: 57 },
  NFLX: { marketCapB: 512, pe: 42.3, forwardPe: 33.1, revenueGrowthPct: 14.8, epsGrowthPct: 22.6, grossMarginPct: 47.9, dividendYieldPct: 0, beta: 1.31, daysToEarnings: 45 },
  COIN: { marketCapB: 79, pe: 58.2, forwardPe: 41.7, revenueGrowthPct: 46.3, epsGrowthPct: 74.1, grossMarginPct: 86.4, dividendYieldPct: 0, beta: 3.12, daysToEarnings: 52 },
  SOFI: { marketCapB: 31, pe: 44.7, forwardPe: 27.9, revenueGrowthPct: 28.3, epsGrowthPct: 62.5, grossMarginPct: 83.1, dividendYieldPct: 0, beta: 1.94, daysToEarnings: 40 },
  INTC: { marketCapB: 183, pe: null, forwardPe: 29.4, revenueGrowthPct: -2.6, epsGrowthPct: -48.2, grossMarginPct: 32.7, dividendYieldPct: 0, beta: 1.08, daysToEarnings: 64 },
  MU: { marketCapB: 267, pe: 21.8, forwardPe: 12.4, revenueGrowthPct: 62.7, epsGrowthPct: 142.3, grossMarginPct: 52.6, dividendYieldPct: 0.38, beta: 1.42, daysToEarnings: 29 },
  SMCI: { marketCapB: 28, pe: 17.9, forwardPe: 12.1, revenueGrowthPct: 41.2, epsGrowthPct: 12.6, grossMarginPct: 11.3, dividendYieldPct: 0, beta: 2.26, daysToEarnings: 48 },
};

export function getReferenceFundamentals(symbol: string): Fundamentals | null {
  const upper = symbol.trim().toUpperCase();
  const row = REFERENCE[upper];
  if (!row) return null;
  return {
    symbol: upper,
    marketCapB: row.marketCapB,
    pe: row.pe,
    forwardPe: row.forwardPe,
    revenueGrowthPct: row.revenueGrowthPct,
    epsGrowthPct: row.epsGrowthPct,
    grossMarginPct: row.grossMarginPct,
    netMarginPct: null,
    dividendYieldPct: row.dividendYieldPct,
    beta: row.beta,
    daysToEarnings: row.daysToEarnings,
    revenueTtmB: null,
    netIncomeTtmB: null,
    epsTtm: null,
    source: "reference",
    score: null,
    headline: "Reference snapshot · not live, not scored",
    asOf: null,
    filedAt: null,
    filingUrl: null,
  };
}
