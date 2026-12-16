/**
 * Fundamentals cache self test. Run with `npm run test:engine`.
 * No network: SEC responses are mocked and the R2 bucket is an in-memory map.
 * Checks that a warm-up writes through the shared bucket and that a second
 * Worker isolate (empty memory) still sees the cached SEC row.
 */
import assert from "node:assert/strict";

const store = new Map<string, string>();
const fakeBucket = {
  async get(key: string) {
    const value = store.get(key);
    return value === undefined ? null : { text: async () => value };
  },
  async put(key: string, value: string) {
    store.set(key, value);
  },
};

const g = globalThis as unknown as Record<string | symbol, unknown>;
g[Symbol.for("__cloudflare-context__")] = {
  env: { NEXT_INC_CACHE_R2_BUCKET: fakeBucket },
  cf: undefined,
  ctx: {},
};

const ends = ["2024-12-31", "2025-03-31", "2025-06-30", "2025-09-30", "2025-12-31"];
function quarter(end: string, val: number) {
  const start = new Date(Date.parse(`${end}T00:00:00Z`) - 90 * 86_400_000).toISOString().slice(0, 10);
  return { start, end, val, filed: end, form: "10-Q" };
}
const facts = {
  facts: {
    "us-gaap": {
      RevenueFromContractWithCustomerExcludingAssessedTax: {
        units: { USD: [100, 110, 120, 125, 130].map((v, i) => quarter(ends[i], v * 1e9)) },
      },
      EarningsPerShareDiluted: {
        units: { "USD/shares": [1, 1.2, 1.3, 1.4, 1.5].map((v, i) => quarter(ends[i], v)) },
      },
      GrossProfit: {
        units: { USD: [60, 66, 72, 75, 80].map((v, i) => quarter(ends[i], v * 0.6e9)) },
      },
      NetIncomeLoss: {
        units: { USD: [20, 22, 24, 25, 26].map((v, i) => quarter(ends[i], v * 0.2e9)) },
      },
    },
    dei: {
      EntityCommonStockSharesOutstanding: {
        units: { shares: [{ end: "2025-12-31", val: 1e9, filed: "2026-01-25" }] },
      },
    },
  },
};
const cikPayload = { "0": { cik_str: 123456, ticker: "TESTX", title: "Test Corp" } };

let fetchCount = 0;
globalThis.fetch = (async (input: RequestInfo | URL) => {
  fetchCount += 1;
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (url.includes("company_tickers.json")) {
    return new Response(JSON.stringify(cikPayload), { status: 200 });
  }
  if (url.includes("CIK0000123456.json")) {
    return new Response(JSON.stringify(facts), { status: 200 });
  }
  return new Response("not found", { status: 404 });
}) as typeof fetch;

async function main() {
  const { warmFundamentals, peekCachedFundamentals, fundamentalsStorage } = await import(
    "@/services/fundamentals"
  );
  assert.equal(fundamentalsStorage(), "r2", "the bound R2 bucket must be detected");

  const first = await warmFundamentals(["TESTX"]);
  assert.deepEqual(first.warmed, ["TESTX"]);
  assert.equal(fetchCount, 2, "one CIK map request plus one company facts request");
  assert.ok(store.has("fundamentals-v1/cik-map"));
  assert.ok(store.has("fundamentals-v1/entry/TESTX"));

  // A different Worker isolate has fresh memory maps but the same R2 bucket.
  g.__signalDeskSecFacts = new Map();
  g.__signalDeskCik = { map: new Map(), expires: 0 };
  g.__signalDeskCikInflight = null;

  const row = await peekCachedFundamentals("TESTX", 100);
  assert.ok(row, "cached row must survive an empty memory map");
  assert.equal(row.source, "SEC EDGAR");
  assert.equal(row.score !== null, true);
  assert.ok(Math.abs((row.pe ?? 0) - 100 / 5.4) < 1e-9, "P/E follows the quote");
  assert.equal(Math.round(row.marketCapB ?? 0), 100);
  assert.equal(row.dividendYieldPct, null);

  const before = fetchCount;
  const second = await warmFundamentals(["TESTX"]);
  assert.deepEqual(second.cached, ["TESTX"]);
  assert.equal(fetchCount, before, "a cached ticker must not call SEC again");

  const missing = await warmFundamentals(["UNKNOWN"]);
  assert.deepEqual(missing.empty, ["UNKNOWN"]);
  assert.equal(fetchCount, before, "CIK map is already cached; unknown tickers need no facts call");
  assert.ok(store.has("fundamentals-v1/entry/UNKNOWN"));
  const again = await warmFundamentals(["UNKNOWN"]);
  assert.deepEqual(again.cached, ["UNKNOWN"]);

  console.log("✅ fundamentals cache checks passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
