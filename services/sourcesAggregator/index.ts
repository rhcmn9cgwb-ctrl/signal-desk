/**
 * Sources aggregator: news, filings and sentiment for a US ticker.
 *
 * Live mode uses Finnhub company news and SEC EDGAR Atom filings (server-side,
 * key stays on the server). Without keys - or when a vendor call fails - the
 * module returns a clearly labelled, deterministic demo set with working
 * links to the original publisher search pages.
 */
import type { Catalyst, NewsItem, SourcesResponse } from "@/lib/types";

const DEMO_HEADLINES: Record<string, string[]> = {
  NVDA: [
    "Nvidia lifts data-center guidance as AI accelerator demand stays supply-constrained",
    "Hyperscaler capex tracker points to another record quarter for accelerator orders",
    "Analysts raise Nvidia price targets after supply-chain checks",
  ],
  AAPL: [
    "Apple services revenue holds up as hardware upgrade cycle extends",
    "iPhone build plans steady into the next quarter, suppliers say",
    "Apple supplier checks point to a quiet but resilient quarter",
  ],
  MSFT: [
    "Microsoft Azure AI workloads drive another quarter of double-digit growth",
    "Copilot seat additions accelerate across enterprise agreements",
    "Cloud margin commentary keeps Microsoft estimates intact",
  ],
  META: [
    "Meta ad pricing stays elevated but engagement growth cools sequentially",
    "Analysts flag rising capex against unchanged 2027 revenue estimates",
    "Meta pushes further into AI assistants while ad load tests users",
  ],
  AMZN: [
    "Amazon AWS backlog builds as enterprise migrations resume",
    "Retail margin commentary improves on logistics efficiency",
    "Amazon advertising growth outpaces core retail",
  ],
  GOOGL: [
    "Alphabet search revenue growth slows as AI answer boxes expand",
    "Regulatory review adds overhang to Alphabet's distribution deals",
    "Cloud growth offsets softer search monetisation",
  ],
  TSLA: [
    "Tesla deliveries miss consensus as EV incentives expire",
    "Analysts cut Tesla estimates on softer gross margin guidance",
    "Tesla energy storage offsets weaker auto revenue",
  ],
  AMD: [
    "AMD data-center GPU ramp tracks plan but margin guide disappoints",
    "Server CPU share gains continue against a high bar",
    "AMD inventory build raises questions into the next quarter",
  ],
  PLTR: [
    "Palantir raises full-year revenue outlook on US commercial strength",
    "Government AI contract awards accelerate in the quarter",
    "Palantir lands another multi-year defence analytics deal",
  ],
  AVGO: [
    "Broadcom custom AI silicon backlog expands with a new hyperscaler",
    "Networking demand keeps Broadcom bookings firm",
    "Broadcom raises dividend as free cash flow grows",
  ],
  NFLX: [
    "Netflix engagement stabilises after the ad-tier launch",
    "Streaming price increases test subscriber churn",
    "Netflix content slate guides a softer subscriber quarter",
  ],
  COIN: [
    "Coinbase trading volumes rebound with crypto volatility",
    "Spot ETF custody fees boost Coinbase revenue mix",
    "Regulatory clarity improves the outlook for exchange volumes",
  ],
  SOFI: [
    "SoFi loan growth steady as deposit costs ease",
    "Fee-based revenue mix offsets net interest margin pressure",
    "SoFi guidance unchanged after a mixed quarter",
  ],
  INTC: [
    "Intel foundry losses widen as 18A ramp costs bite",
    "Intel loses another data-center socket to competitors",
    "Intel capex review raises questions on the foundry roadmap",
  ],
  MU: [
    "Micron HBM capacity sold out through next year",
    "Memory pricing cycle stays tight on AI demand",
    "Micron guides record quarter as HBM pricing climbs",
  ],
  SMCI: [
    "Super Micro margins compress on AI server mix",
    "Auditor commentary keeps Super Micro under pressure",
    "AI server orders grow but pricing power weakens",
  ],
};

const SOURCES = [
  { name: "Reuters", url: (t: string) => `https://www.reuters.com/site-search/?query=${t}` },
  { name: "Bloomberg", url: (t: string) => `https://www.bloomberg.com/search?query=${t}` },
  { name: "CNBC", url: (t: string) => `https://www.cnbc.com/search/?query=${t}` },
  { name: "MarketWatch", url: (t: string) => `https://www.marketwatch.com/search?q=${t}` },
  { name: "Yahoo Finance", url: (t: string) => `https://finance.yahoo.com/quote/${t}/news` },
  { name: "Barron's", url: (t: string) => `https://www.barrons.com/search?q=${t}` },
  { name: "Investor's Business Daily", url: (t: string) => `https://www.investors.com/search/?q=${t}` },
  { name: "SEC EDGAR", url: (t: string) => `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&company=${t}&type=&dateb=&owner=include&count=40` },
];

function hashString(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const POSITIVE_TONE: Record<string, number> = {
  NVDA: 34, AAPL: 18, MSFT: 24, META: -14, AMZN: 20, GOOGL: -22, TSLA: -30,
  AMD: -12, PLTR: 30, AVGO: 26, NFLX: 8, COIN: 10, SOFI: 2, INTC: -28, MU: -10, SMCI: -32,
};

function demoItems(symbol: string, limit: number): NewsItem[] {
  const rand = mulberry32(hashString(`${symbol}:news`));
  const headlines = DEMO_HEADLINES[symbol] ?? [
    `${symbol} trades on sector flows as traders await the next catalyst`,
    `${symbol} options activity picks up into the next earnings window`,
  ];
  const tone = POSITIVE_TONE[symbol] ?? 6;
  const now = Date.now();
  const items: NewsItem[] = [];

  for (let i = 0; i < limit; i += 1) {
    const sourceIndex = Math.floor(rand() * SOURCES.length);
    const source = SOURCES[sourceIndex];
    const category: NewsItem["category"] =
      i % 7 === 3 ? "analyst" : i % 9 === 5 ? "earnings" : i % 11 === 7 ? "filings" : i % 13 === 9 ? "social" : "news";
    const title =
      category === "filings"
        ? `${symbol} files ${i % 2 === 0 ? "8-K" : "10-Q"} with the SEC`
        : category === "analyst"
          ? `Analyst update: ${symbol} ${tone >= 0 ? "target raised" : "estimate trimmed"} after channel checks`
          : category === "earnings"
            ? `${symbol} earnings preview: options market prices a wide move`
            : category === "social"
              ? `Retail flows rotate into ${symbol} as sentiment ${tone >= 0 ? "improves" : "weakens"}`
              : headlines[i % headlines.length];
    const sentiment =
      category === "filings"
        ? 0
        : Math.max(-100, Math.min(100, tone + (rand() - 0.5) * 26));
    items.push({
      id: `${symbol}-demo-${i}`,
      symbol,
      title,
      summary:
        category === "filings"
          ? `Regulatory filing link for ${symbol}. Open the original document index on SEC EDGAR.`
          : `Demo aggregation entry. Open ${source.name} for the original reporting and full context.`,
      source: source.name,
      url: source.url(symbol),
      publishedAt: now - (i + 1) * (1000 * 60 * 60 * (1.5 + rand() * 6)),
      category,
      sentiment: Math.round(sentiment),
      tickers: [symbol],
    });
  }
  return items.sort((a, b) => b.publishedAt - a.publishedAt);
}

function lexiconSentiment(text: string): number {
  const positive = ["beat", "raise", "growth", "record", "outperform", "upgrade", "strong", "surge", "expand", "profit", "buyback", "wins", "accelerat"];
  const negative = ["miss", "cut", "weak", "downgrade", "loss", "probe", "lawsuit", "decline", "slow", "warn", "layoff", "recall", "pressure"];
  const lower = text.toLowerCase();
  let score = 0;
  for (const word of positive) if (lower.includes(word)) score += 18;
  for (const word of negative) if (lower.includes(word)) score -= 18;
  return Math.max(-100, Math.min(100, score));
}

function stripTags(value: string): string {
  return decodeXml(value.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

/** Yahoo Finance headline RSS: no key, real publisher links. */
async function fetchYahooNews(symbol: string, limit: number): Promise<NewsItem[]> {
  const res = await fetch(
    `https://feeds.finance.yahoo.com/rss/2.0/headline?s=${encodeURIComponent(symbol)}&region=US&lang=en-US`,
    {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; SignalDesk/1.0)", Accept: "application/rss+xml" },
    },
  );
  if (!res.ok) throw new Error(`Yahoo RSS HTTP ${res.status}`);
  const xml = await res.text();
  const blocks = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, limit);
  const items: NewsItem[] = [];
  for (const [i, block] of blocks.entries()) {
    const entry = block[1];
    const title = stripTags(entry.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "");
    const url = stripTags(entry.match(/<link>([\s\S]*?)<\/link>/)?.[1] ?? "");
    const published = Date.parse(stripTags(entry.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] ?? ""));
    const publisher = stripTags(entry.match(/<source[^>]*>([\s\S]*?)<\/source>/)?.[1] ?? "Yahoo Finance");
    if (!title || !url) continue;
    items.push({
      id: `yahoo-${symbol}-${i}`,
      symbol,
      title,
      summary: `Headline from ${publisher}. Open the original article for the full text.`,
      source: publisher || "Yahoo Finance",
      url,
      publishedAt: Number.isFinite(published) ? published : Date.now(),
      category: "news",
      sentiment: lexiconSentiment(title),
      tickers: [symbol],
    });
  }
  return items;
}

interface StocktwitsMessage {
  id?: number;
  body?: string;
  created_at?: string;
  user?: { username?: string };
  entities?: { sentiment?: { basic?: string | null } };
}

/** Stocktwits public stream: real trader posts with an explicit sentiment tag. */
async function fetchStocktwits(symbol: string): Promise<NewsItem[]> {
  const res = await fetch(
    `https://api.stocktwits.com/api/2/streams/symbol/${encodeURIComponent(symbol)}.json`,
    {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; SignalDesk/1.0)", Accept: "application/json" },
    },
  );
  if (!res.ok) throw new Error(`Stocktwits HTTP ${res.status}`);
  const payload = (await res.json()) as { messages?: StocktwitsMessage[] };
  const items: NewsItem[] = [];
  for (const [i, message] of (payload.messages ?? []).slice(0, 6).entries()) {
    const body = decodeXml(message.body ?? "").replace(/\s+/g, " ").trim();
    if (!body) continue;
    const basic = message.entities?.sentiment?.basic ?? null;
    const sentiment = basic === "Bullish" ? 55 : basic === "Bearish" ? -55 : lexiconSentiment(body);
    items.push({
      id: `stocktwits-${symbol}-${message.id ?? i}`,
      symbol,
      title: `@${message.user?.username ?? "trader"}: ${body.slice(0, 140)}`,
      summary: basic ? `Trader post tagged ${basic.toLowerCase()}.` : "Trader post without a sentiment tag.",
      source: "Stocktwits",
      url: `https://stocktwits.com/symbol/${encodeURIComponent(symbol)}`,
      publishedAt: Date.parse(message.created_at ?? "") || Date.now(),
      category: "social",
      sentiment,
      tickers: [symbol],
    });
  }
  return items;
}

function dedupeItems(items: NewsItem[]): NewsItem[] {
  const seen = new Set<string>();
  const out: NewsItem[] = [];
  for (const item of items.sort((a, b) => b.publishedAt - a.publishedAt)) {
    const key = item.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 90);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

interface FinnhubNews {
  id?: number;
  headline?: string;
  summary?: string;
  source?: string;
  url?: string;
  datetime?: number;
  related?: string;
}

async function fetchFinnhubNews(symbol: string, limit: number): Promise<NewsItem[]> {
  const key = process.env.FINNHUB_API_KEY;
  if (!key) return [];
  const to = new Date();
  const from = new Date(Date.now() - 1000 * 60 * 60 * 24 * 21);
  const url =
    `https://finnhub.io/api/v1/company-news?symbol=${encodeURIComponent(symbol)}` +
    `&from=${from.toISOString().slice(0, 10)}&to=${to.toISOString().slice(0, 10)}` +
    `&token=${encodeURIComponent(key)}`;
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Finnhub news HTTP ${res.status}`);
  const payload = (await res.json()) as FinnhubNews[];
  return payload
    .filter((item) => item.headline && item.url)
    .slice(0, limit)
    .map((item, i) => {
      const text = `${item.headline ?? ""} ${item.summary ?? ""}`;
      return {
        id: `finnhub-${item.id ?? i}`,
        symbol,
        title: item.headline ?? "",
        summary: (item.summary ?? "").slice(0, 260),
        source: item.source || "Finnhub",
        url: item.url ?? "",
        publishedAt: (item.datetime ?? Date.now() / 1000) * 1000,
        category: "news" as const,
        sentiment: lexiconSentiment(text),
        tickers: [symbol],
      };
    });
}

function decodeXml(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

async function fetchEdgarFilings(symbol: string): Promise<NewsItem[]> {
  const res = await fetch(
    `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&company=${encodeURIComponent(symbol)}` +
      `&type=&dateb=&owner=include&count=12&output=atom`,
    {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
      headers: {
        "User-Agent":
          process.env.SEC_USER_AGENT?.trim() ||
          "SignalDesk research dashboard contact@example.com",
        Accept: "application/atom+xml",
      },
    },
  );
  if (!res.ok) throw new Error(`EDGAR HTTP ${res.status}`);
  const xml = await res.text();
  const blocks = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].slice(0, 6);
  const items: NewsItem[] = [];
  for (const [i, block] of blocks.entries()) {
    const entry = block[1];
    const title = decodeXml(entry.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "");
    const href = entry.match(/<link[^>]*href="([^"]+)"/)?.[1] ?? "";
    const updated = entry.match(/<updated>([\s\S]*?)<\/updated>/)?.[1] ?? "";
    if (!title || !href) continue;
    const published = Date.parse(updated) || Date.now();
    items.push({
      id: `edgar-${symbol}-${i}`,
      symbol,
      title: title.replace(/\s+/g, " "),
      summary: `SEC EDGAR filing for ${symbol}. Open the original filing index.`,
      source: "SEC EDGAR",
      url: href,
      publishedAt: published,
      category: "filings",
      sentiment: 0,
      tickers: [symbol],
    });
  }
  return items;
}

function summarize(symbol: string, items: NewsItem[]): SourcesResponse["sentiment"] {
  const sample = items.slice(0, 20);
  const positive = sample.filter((i) => i.sentiment > 12).length;
  const negative = sample.filter((i) => i.sentiment < -12).length;
  const neutral = sample.length - positive - negative;
  const score = sample.length
    ? sample.reduce((sum, i) => sum + i.sentiment, 0) / sample.length
    : 0;
  return {
    score: Math.round(score),
    label: score > 12 ? "bullish" : score < -12 ? "bearish" : "neutral",
    positive,
    neutral,
    negative,
    sampleSize: sample.length,
  };
}

const globalCache = globalThis as unknown as {
  __signalDeskSources?: Map<string, { value: SourcesResponse; expires: number }>;
};
const sourceCache: Map<string, { value: SourcesResponse; expires: number }> =
  globalCache.__signalDeskSources ?? new Map();
globalCache.__signalDeskSources = sourceCache;

function ttlSeconds(): number {
  const parsed = Number(process.env.NEWS_CACHE_TTL);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 120;
}

export async function getSources(symbol: string, limit = 12): Promise<SourcesResponse> {
  const upper = symbol.trim().toUpperCase();
  const cacheKey = `${upper}:${limit}`;
  const hit = sourceCache.get(cacheKey);
  if (hit && hit.expires > Date.now()) return hit.value;

  let items: NewsItem[] = [];
  let mode: SourcesResponse["mode"] = "demo";

  try {
    const [finnhub, yahoo, social, filings] = await Promise.all([
      fetchFinnhubNews(upper, limit).catch(() => [] as NewsItem[]),
      fetchYahooNews(upper, limit).catch(() => [] as NewsItem[]),
      fetchStocktwits(upper).catch(() => [] as NewsItem[]),
      fetchEdgarFilings(upper).catch(() => [] as NewsItem[]),
    ]);
    // Headlines and filings first, then a few social posts. Social is capped so
    // chatter cannot push reporting out of the list.
    const head = dedupeItems([...finnhub, ...yahoo, ...filings]);
    const seen = new Set(head.map((item) => item.title.toLowerCase().slice(0, 80)));
    const tail = dedupeItems(social)
      .filter((item) => !seen.has(item.title.toLowerCase().slice(0, 80)))
      .slice(0, 4);
    items = [...head, ...tail];
    if (items.length > 0) mode = "live";
  } catch {
    items = [];
  }

  if (items.length === 0) {
    items = demoItems(upper, limit);
    mode = "demo";
  }

  const value: SourcesResponse = {
    symbol: upper,
    generatedAt: Date.now(),
    mode,
    items: items.slice(0, limit),
    sentiment: summarize(upper, items),
  };
  sourceCache.set(cacheKey, { value, expires: Date.now() + ttlSeconds() * 1000 });
  return value;
}

/**
 * Cached-only catalyst for hot paths (the watchlist scan). Returns neutral
 * sentiment when nothing is cached, so one request never fans out to three
 * news sources per symbol.
 */
export function peekCatalyst(symbol: string, limit = 10): Catalyst {
  const hit = sourceCache.get(`${symbol.trim().toUpperCase()}:${limit}`);
  if (!hit || hit.expires < Date.now()) return { sentiment: 0, headlineCount: 0 };
  const top = hit.value.items[0];
  return {
    sentiment: hit.value.sentiment.score,
    headlineCount: hit.value.sentiment.sampleSize,
    topHeadline: top?.title,
  };
}

/** Lightweight catalyst input for the analysis engine. */
export async function getCatalyst(symbol: string): Promise<Catalyst> {
  try {
    const sources = await getSources(symbol, 10);
    const top = sources.items[0];
    return {
      sentiment: sources.sentiment.score,
      headlineCount: sources.sentiment.sampleSize,
      topHeadline: top?.title,
    };
  } catch {
    return {
      sentiment: 0,
      headlineCount: 0,
    };
  }
}
