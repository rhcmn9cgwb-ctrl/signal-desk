export interface InflationReading {
  latest: number | null;
  previous: number | null;
  asOf: string | null;
}

/** -3..3 points; positive means the backdrop supports risk assets. */
export function macroAdjustment(score: number): number {
  return Math.max(-3, Math.min(3, Math.round(score / 25)));
}

/** "YYYY-MM-DD" or "YYYY-MM" -> "YYYY-MM"; null when it is not a real month. */
export function monthKey(value: string): string | null {
  const match = value.match(/^(\d{4})-(\d{2})/);
  if (!match) return null;
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  return `${match[1]}-${match[2]}`;
}

/**
 * Parse the datasets/cpi-us CSV ("Date,Index,Inflation") into monthly index
 * levels. The last column is the month-over-month rate and is not used here.
 */
export function parseCpiCsv(text: string): Array<{ date: string; value: number }> {
  const [header, ...rows] = text.trim().split(/\r?\n/);
  const columns = (header ?? "").split(",").map((cell) => cell.trim().toLowerCase());
  const dateCol = columns.indexOf("date");
  const indexCol = columns.indexOf("index");
  if (dateCol < 0 || indexCol < 0) throw new Error("CPI CSV: unexpected header");
  const out: Array<{ date: string; value: number }> = [];
  for (const row of rows) {
    const cells = row.split(",");
    const key = monthKey((cells[dateCol] ?? "").trim());
    const value = Number(cells[indexCol]);
    if (!key || !Number.isFinite(value) || value <= 0) continue;
    out.push({ date: key, value });
  }
  return out;
}

/**
 * CPI index levels -> year-over-year percent for the newest month and the
 * newest earlier month that also has a year-ago reading. Matching by calendar
 * month keeps gaps (for example a missed release) from shifting the comparison.
 */
export function inflationYoY(series: Array<{ date: string; value: number }>): InflationReading {
  const byMonth = new Map<string, number>();
  for (const row of series) {
    const key = monthKey(row.date);
    if (!key || !Number.isFinite(row.value) || row.value <= 0) continue;
    byMonth.set(key, row.value);
  }
  const keys = [...byMonth.keys()].sort();
  const readings: Array<{ key: string; value: number }> = [];
  for (let i = keys.length - 1; i >= 0 && readings.length < 2; i -= 1) {
    const key = keys[i];
    const [year, month] = key.split("-").map(Number);
    const now = byMonth.get(key);
    const then = byMonth.get(`${year - 1}-${String(month).padStart(2, "0")}`);
    if (now === undefined || then === undefined || then <= 0) continue;
    readings.push({ key, value: ((now - then) / then) * 100 });
  }
  if (readings.length === 0) return { latest: null, previous: null, asOf: null };
  return {
    latest: readings[0].value,
    previous: readings[1]?.value ?? null,
    asOf: readings[0].key,
  };
}
