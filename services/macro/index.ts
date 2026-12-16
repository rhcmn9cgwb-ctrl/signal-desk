/**
 * Macro backdrop from free, official sources (no key):
 *  - 10-year Treasury yield: FRED DGS10 locally; US Treasury daily yield curve
 *    on Cloudflare Workers, where FRED is unreachable.
 *  - US inflation: monthly BLS CPI-U (not seasonally adjusted), year over year,
 *    from FRED locally and from the datasets/cpi-us GitHub mirror (BLS data)
 *    on Workers. A reading older than six months is rejected; the World Bank
 *    annual rate stays as a labelled last resort.
 *  - Volatility regime: VIX from the active market provider.
 *
 * The service returns numbers and a regime, not prose, so the UI can show it
 * in any language. Cached for six hours: these series are daily or monthly.
 */
import type { MacroSnapshot } from "@/lib/types";
import { inflationYoY, parseCpiCsv } from "@/lib/macro";
import type { InflationReading } from "@/lib/macro";
import { loadCandles } from "@/services/marketData";
import { isWorkersRuntime } from "@/lib/runtime";

const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const USER_AGENT = "Mozilla/5.0 (compatible; SignalDesk/1.0)";

interface Cached {
  value: MacroSnapshot;
  expires: number;
}

const globalStore = globalThis as unknown as { __signalDeskMacro?: Cached };

/** FRED CSV: header plus date,value rows; "." marks a missing observation. */
function parseCsv(text: string): Array<{ date: string; value: number }> {
  const rows = text.trim().split(/\r?\n/).slice(1);
  const out: Array<{ date: string; value: number }> = [];
  for (const row of rows) {
    const [date, raw] = row.split(",");
    const clean = raw?.trim() ?? "";
    const value = Number(clean);
    if (!date || !clean || clean === "." || !Number.isFinite(value)) continue;
    out.push({ date: date.trim(), value });
  }
  return out;
}

async function fredSeries(id: string): Promise<Array<{ date: string; value: number }>> {
  const res = await fetch(
    `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(id)}`,
    {
      cache: "no-store",
      signal: AbortSignal.timeout(9000),
      headers: { "User-Agent": USER_AGENT, Accept: "text/csv" },
    },
  );
  if (!res.ok) throw new Error(`FRED ${id} HTTP ${res.status}`);
  const series = parseCsv(await res.text());
  if (series.length === 0) throw new Error(`FRED ${id} empty`);
  return series;
}

/** Treasury writes dates as MM/DD/YYYY; other sources use ISO. */
function usDate(value: string): Date | null {
  const match = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const parsed = match
    ? new Date(Date.UTC(Number(match[3]), Number(match[1]) - 1, Number(match[2])))
    : new Date(`${value}T00:00:00Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** 10-year yield from the US Treasury daily yield curve (official, no key). */
async function treasuryYield(): Promise<{ value: number; date: string; change1m: number | null }> {
  const year = new Date().getUTCFullYear();
  const res = await fetch(
    `https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${year}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${year}&page&_format=csv`,
    { cache: "no-store", signal: AbortSignal.timeout(9000), headers: { "User-Agent": USER_AGENT } },
  );
  if (!res.ok) throw new Error(`Treasury HTTP ${res.status}`);
  const lines = (await res.text()).split(/\r?\n/).filter(Boolean);
  const header = lines.shift()?.split(",").map((cell) => cell.replace(/^"|"$/g, "")) ?? [];
  const column = header.indexOf("10 Yr");
  if (column < 0) throw new Error("Treasury: 10 Yr column missing");
  const rows = lines
    .map((line) => {
      const cells = line.split(",");
      const date = cells[0]?.replace(/^"|"$/g, "") ?? "";
      return { date, value: Number(cells[column]), time: usDate(date) };
    })
    .filter(
      (row): row is { date: string; value: number; time: Date } =>
        Boolean(row.time) && Number.isFinite(row.value) && row.value > 0,
    )
    .sort((a, b) => b.time.getTime() - a.time.getTime());
  if (rows.length === 0) throw new Error("Treasury empty");
  const latest = rows[0];
  const cutoff = new Date(latest.time.getTime());
  cutoff.setUTCDate(cutoff.getUTCDate() - 30);
  const monthAgo = rows.find((row) => row.time <= cutoff) ?? rows[rows.length - 1];
  return {
    value: latest.value,
    date: latest.time.toISOString().slice(0, 10),
    change1m: Number((latest.value - monthAgo.value).toFixed(2)),
  };
}

/** Annual US inflation from the World Bank (official, no key). */
async function worldBankInflation(): Promise<{
  latest: number;
  previous: number | null;
  asOf: string;
}> {
  const res = await fetch(
    "https://api.worldbank.org/v2/country/USA/indicator/FP.CPI.TOTL.ZG?format=json&per_page=10&date=2015:2026",
    { cache: "no-store", signal: AbortSignal.timeout(9000) },
  );
  if (!res.ok) throw new Error(`World Bank HTTP ${res.status}`);
  const payload = (await res.json()) as unknown;
  if (!Array.isArray(payload) || payload.length < 2 || !Array.isArray(payload[1])) {
    throw new Error("World Bank: unexpected payload");
  }
  const rows = (payload[1] as Array<{ date?: string; value?: number | null }>)
    .filter((row) => typeof row.value === "number" && row.date)
    .sort((a, b) => Number(b.date) - Number(a.date));
  if (rows.length === 0) throw new Error("World Bank empty");
  const latest = rows[0];
  const previous = rows[1];
  return {
    latest: latest.value as number,
    previous: typeof previous?.value === "number" ? previous.value : null,
    asOf: `${latest.date}`,
  };
}

/**
 * Monthly CPI-U index from the datasets/cpi-us GitHub repository, a mirror of
 * the BLS series (no key, reachable from Cloudflare Workers).
 */
async function githubCpi(): Promise<Array<{ date: string; value: number }>> {
  const res = await fetch("https://raw.githubusercontent.com/datasets/cpi-us/main/data/cpiai.csv", {
    cache: "no-store",
    signal: AbortSignal.timeout(9000),
    headers: { "User-Agent": USER_AGENT, Accept: "text/csv" },
  });
  if (!res.ok) throw new Error(`GitHub CPI HTTP ${res.status}`);
  const series = parseCpiCsv(await res.text());
  if (series.length < 14) throw new Error("GitHub CPI empty");
  return series;
}

/** A monthly reading older than six months is stale; try the next source. */
function assertFreshMonthly(asOf: string, source: string): void {
  const match = asOf.match(/^(\d{4})-(\d{2})$/);
  if (!match) throw new Error(`${source}: bad period ${asOf}`);
  const now = new Date();
  const age =
    (now.getUTCFullYear() - Number(match[1])) * 12 + (now.getUTCMonth() + 1 - Number(match[2]));
  if (age > 6) throw new Error(`${source}: stale (${asOf})`);
}

function vixRegime(vix: number | null, change20d: number | null): number {
  if (vix === null) return 0;
  let score = 0;
  if (vix < 15) score += 15;
  else if (vix < 20) score += 5;
  else if (vix < 25) score -= 5;
  else if (vix < 30) score -= 12;
  else score -= 22;
  if (change20d !== null && change20d > 3) score -= 5;
  if (change20d !== null && change20d < -3) score += 5;
  return score;
}

function rateScore(yield10y: number | null, change1m: number | null): number {
  if (yield10y === null) return 0;
  let score = 0;
  if (yield10y < 3) score += 10;
  else if (yield10y <= 4) score += 2;
  else if (yield10y <= 4.5) score -= 5;
  else score -= 12;
  if (change1m !== null) {
    if (change1m > 0.25) score -= 8;
    else if (change1m > 0.1) score -= 3;
    else if (change1m < -0.25) score += 8;
    else if (change1m < -0.1) score += 3;
  }
  return score;
}

function inflationScore(latest: number | null, previous: number | null): number {
  if (latest === null) return 0;
  let score = 0;
  if (latest < 2) score += 6;
  else if (latest <= 3) score += 3;
  else if (latest <= 4) score -= 4;
  else score -= 12;
  if (previous !== null) {
    if (latest < previous - 0.05) score += 4;
    else if (latest > previous + 0.05) score -= 4;
  }
  return score;
}

function clamp(value: number): number {
  return Math.max(-100, Math.min(100, Math.round(value)));
}

function emptySnapshot(): MacroSnapshot {
  return {
    available: false,
    asOf: null,
    yield10y: null,
    yield10yChange1m: null,
    inflationYoY: null,
    inflationPreviousYoY: null,
    inflationAsOf: null,
    vix: null,
    vixChange20d: null,
    score: 0,
    regime: "neutral",
    source: "",
  };
}

async function computeMacro(): Promise<MacroSnapshot> {
  const snapshot = emptySnapshot();
  const onWorkers = isWorkersRuntime();
  const sources: string[] = [];

  // 10-year yield: FRED locally, official Treasury CSV everywhere.
  let rateSource = "";
  if (!onWorkers) {
    try {
      const yields = await fredSeries("DGS10");
      const latest = yields[yields.length - 1];
      const monthAgo = yields[Math.max(0, yields.length - 22)];
      snapshot.yield10y = Number(latest.value.toFixed(2));
      snapshot.asOf = latest.date;
      snapshot.yield10yChange1m = Number((latest.value - monthAgo.value).toFixed(2));
      rateSource = "FRED";
    } catch {
      // Try the Treasury below.
    }
  }
  if (!rateSource) {
    try {
      const rate = await treasuryYield();
      snapshot.yield10y = Number(rate.value.toFixed(2));
      snapshot.asOf = rate.date;
      snapshot.yield10yChange1m = rate.change1m;
      rateSource = "US Treasury";
    } catch {
      // Yield unavailable from every source.
    }
  }
  if (rateSource) {
    snapshot.available = true;
    sources.push(rateSource);
  }

  // US inflation. Workers cannot reach FRED, so they use the GitHub BLS mirror.
  const applyInflation = (
    latest: number,
    previous: number | null,
    asOf: string | null,
    source: string,
  ): void => {
    snapshot.inflationYoY = Number(latest.toFixed(2));
    snapshot.inflationPreviousYoY = previous === null ? null : Number(previous.toFixed(2));
    snapshot.inflationAsOf = asOf;
    snapshot.available = true;
    sources.push(source);
  };
  const inflationSources: Array<{ source: string; load: () => Promise<InflationReading> }> = [];
  if (!onWorkers) {
    inflationSources.push({
      source: "FRED",
      load: async () => inflationYoY(await fredSeries("CPIAUCNS")),
    });
  }
  inflationSources.push({
    source: "BLS via GitHub",
    load: async () => inflationYoY(await githubCpi()),
  });

  let inflationApplied = false;
  for (const { source, load } of inflationSources) {
    try {
      const reading = await load();
      if (reading.latest === null || !reading.asOf) throw new Error(`${source}: no reading`);
      assertFreshMonthly(reading.asOf, source);
      applyInflation(reading.latest, reading.previous, reading.asOf, source);
      inflationApplied = true;
      break;
    } catch {
      // Try the next source.
    }
  }
  if (!inflationApplied) {
    try {
      const annual = await worldBankInflation();
      applyInflation(annual.latest, annual.previous, annual.asOf, "World Bank (Jahr)");
    } catch {
      // CPI unavailable from every source.
    }
  }

  let vixSource = "";
  try {
    const { candles, source } = await loadCandles("VIX", "1D", 260);
    if (candles.length > 21) {
      const last = candles[candles.length - 1].close;
      const prior = candles[candles.length - 21].close;
      snapshot.vix = Number(last.toFixed(2));
      snapshot.vixChange20d = Number((last - prior).toFixed(2));
      vixSource = source === "live" ? "Yahoo Finance" : "demo VIX";
      snapshot.available = true;
    }
  } catch {
    // VIX unavailable.
  }

  snapshot.source = [...new Set([...sources, vixSource].filter(Boolean))].join(" · ");
  snapshot.score = clamp(
    rateScore(snapshot.yield10y, snapshot.yield10yChange1m) +
      inflationScore(snapshot.inflationYoY, snapshot.inflationPreviousYoY) +
      vixRegime(snapshot.vix, snapshot.vixChange20d),
  );
  snapshot.regime =
    snapshot.score >= 12 ? "risk-on" : snapshot.score <= -12 ? "risk-off" : "neutral";
  return snapshot;
}

export async function getMacro(): Promise<MacroSnapshot> {
  const cached = globalStore.__signalDeskMacro;
  if (cached && cached.expires > Date.now()) return cached.value;
  const value = await computeMacro();
  globalStore.__signalDeskMacro = { value, expires: Date.now() + CACHE_TTL_MS };
  return value;
}
