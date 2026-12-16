/**
 * Deterministic demo feed.
 *
 * Produces realistic OHLCV paths per symbol and interval without any network
 * access. A fixed seed makes the technical situation reproducible; a small
 * time-bucketed tick on the last bar makes the UI feel live.
 */
import type { Candle, DemoProfile, Interval, SymbolMeta } from "@/lib/types";
import { INTERVAL_SECONDS } from "@/lib/types";
import { normalizeCandles } from "@/services/marketData/types";

interface Config {
  count: number;
  vol: number;
  drift: number;
  volumeBase: number;
}

const INTERVAL_CONFIG: Record<Interval, Config> = {
  "15m": { count: 320, vol: 0.0042, drift: 0.0009, volumeBase: 0.22 },
  "1h": { count: 320, vol: 0.0072, drift: 0.0014, volumeBase: 0.55 },
  "4h": { count: 300, vol: 0.0105, drift: 0.0018, volumeBase: 1.1 },
  "1D": { count: 300, vol: 0.0175, drift: 0.0022, volumeBase: 4.2 },
  "1W": { count: 160, vol: 0.042, drift: 0.0048, volumeBase: 20 },
};

const DRIFT_MULT: Record<DemoProfile, number> = {
  breakout: 0.55,
  pullback: 0.75,
  uptrend: 0.7,
  downtrend: -0.55,
  distribution: 0.9,
  breakdown: 0.05,
  oversold: -0.25,
  overbought: 0.95,
  range: 0,
};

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

function shapePath(
  profile: DemoProfile,
  p0: number,
  len: number,
  rand: () => number,
  vol: number,
): { closes: number[]; lastShape: "hammer" | "star" | null; spike: boolean } {
  const closes: number[] = [];
  const noise = (scale: number) => (rand() - 0.5) * scale;

  switch (profile) {
    case "breakout": {
      const base = p0 * 1.005;
      for (let i = 0; i < len - 3; i += 1) {
        closes.push(base * (1 + noise(vol * 1.4)));
      }
      const lastBase = closes[closes.length - 1];
      closes.push(lastBase * 1.011, lastBase * 1.025, lastBase * 1.039);
      return { closes, lastShape: null, spike: true };
    }
    case "breakdown": {
      const base = p0 * 0.985;
      for (let i = 0; i < len - 3; i += 1) {
        closes.push(base * (1 + noise(vol * 1.3)));
      }
      const lastBase = closes[closes.length - 1];
      closes.push(lastBase * 0.983, lastBase * 0.955, lastBase * 0.938);
      return { closes, lastShape: null, spike: true };
    }
    case "pullback": {
      const rise = 0.0045;
      let price = p0 * 0.94;
      for (let i = 0; i < len - 7; i += 1) {
        price *= 1 + rise + noise(vol * 0.7);
        closes.push(price);
      }
      for (let i = 0; i < 7; i += 1) {
        price *= 1 - 0.0058 + noise(vol * 0.35);
        closes.push(price);
      }
      return { closes, lastShape: null, spike: false };
    }
    case "uptrend": {
      let price = p0 * 0.93;
      for (let i = 0; i < len; i += 1) {
        price *= 1 + 0.0028 + noise(vol * 0.85);
        closes.push(price);
      }
      return { closes, lastShape: null, spike: false };
    }
    case "downtrend": {
      let price = p0 * 1.08;
      for (let i = 0; i < len - 7; i += 1) {
        price *= 1 - 0.0036 + noise(vol * 0.8);
        closes.push(price);
      }
      for (let i = 0; i < 6; i += 1) {
        price *= 1 + 0.0062 + noise(vol * 0.3);
        closes.push(price);
      }
      price *= 0.994;
      closes.push(price);
      return { closes, lastShape: null, spike: false };
    }
    case "distribution": {
      let price = p0 * 0.9;
      for (let i = 0; i < len - 4; i += 1) {
        price *= 1 + 0.0034 + noise(vol * 0.8);
        closes.push(price);
      }
      price *= 1.012;
      closes.push(price);
      price *= 1.004;
      closes.push(price);
      price *= 0.985;
      closes.push(price);
      price *= 0.988;
      closes.push(price);
      return { closes, lastShape: "star", spike: false };
    }
    case "oversold": {
      let price = p0 * 1.06;
      for (let i = 0; i < len - 13; i += 1) {
        price *= 1 + 0.0002 + noise(vol * 0.8);
        closes.push(price);
      }
      for (let i = 0; i < 11; i += 1) {
        price *= 1 - 0.0125 - rand() * 0.004;
        closes.push(price);
      }
      price *= 1.022;
      closes.push(price);
      return { closes, lastShape: "hammer", spike: true };
    }
    case "overbought": {
      let price = p0 * 0.93;
      for (let i = 0; i < len - 3; i += 1) {
        price *= 1 + 0.0042 + noise(vol * 0.7);
        closes.push(price);
      }
      price *= 1.012;
      closes.push(price);
      price *= 1.005;
      closes.push(price);
      price *= 0.994;
      closes.push(price);
      return { closes, lastShape: "star", spike: false };
    }
    default: {
      for (let i = 0; i < len; i += 1) {
        closes.push(p0 * (1 + Math.sin(i / 6) * 0.018 + noise(vol * 0.5)));
      }
      return { closes, lastShape: null, spike: false };
    }
  }
}

export function generateDemoCandles(
  meta: SymbolMeta,
  interval: Interval,
  nowMs = Date.now(),
): Candle[] {
  const cfg = INTERVAL_CONFIG[interval];
  const barSeconds = INTERVAL_SECONDS[interval];
  const rand = mulberry32(hashString(`${meta.symbol}:${interval}`));
  const len = cfg.count;

  // --- base random walk ---------------------------------------------------
  const walk: number[] = [1];
  const drift = cfg.drift * DRIFT_MULT[meta.demoProfile];
  for (let i = 1; i < len - 32; i += 1) {
    const cycle = Math.sin(i / 17) * cfg.vol * 0.5;
    const ret = drift + (rand() - 0.5) * cfg.vol * 2 + cycle * 0.2;
    walk.push(walk[i - 1] * (1 + ret));
  }

  // --- replace the last 32 bars with a profile-specific shape -------------
  const p0 = walk[walk.length - 1];
  const shape = shapePath(meta.demoProfile, p0, 32, rand, cfg.vol);
  const closes = [...walk, ...shape.closes].map((c) => Math.max(0.5, c));

  // --- scale so the latest close equals the demo reference price ----------
  const scale = meta.basePrice / closes[closes.length - 1];
  const rawCloses = closes.map((c) => c * scale);

  const prices: Candle[] = [];
  const volumeBase = 18_000_000 * cfg.volumeBase * (0.6 + rand() * 0.9);
  const lastIndex = rawCloses.length - 1;

  for (let i = 0; i < rawCloses.length; i += 1) {
    const close = rawCloses[i];
    const prevClose = i === 0 ? close / (1 + cfg.drift) : rawCloses[i - 1];
    const gap = (rand() - 0.5) * cfg.vol * 0.25;
    const open = prevClose * (1 + gap);
    const barRange = Math.max(Math.abs(close - open), close * cfg.vol * (0.35 + rand() * 0.7));
    let high = Math.max(open, close) + barRange * rand() * 0.55;
    let low = Math.min(open, close) - barRange * rand() * 0.55;
    let volume = volumeBase * (0.55 + rand() * 0.9) * (1 + Math.abs(close / prevClose - 1) / cfg.vol * 0.12);

    const isFinalSpike = i === lastIndex && shape.spike;
    if (isFinalSpike) {
      high = Math.max(high, close * 1.002);
      low = Math.min(low, open * 0.997);
      volume *= 2.6;
    }
    if (i === lastIndex - 1 && shape.spike) volume *= 1.7;
    if (meta.demoProfile === "pullback" && i >= lastIndex - 4) volume *= 0.62;
    if (meta.demoProfile === "downtrend" && i >= lastIndex - 5) volume *= 0.72;
    if (meta.demoProfile === "distribution" && i >= lastIndex - 1) volume *= 1.5;
    if (meta.demoProfile === "breakout" && i >= lastIndex - 2) volume *= 1.9;
    if (meta.demoProfile === "breakdown" && i >= lastIndex - 2) volume *= 1.9;

    if (i === lastIndex && shape.lastShape === "hammer") {
      const body = Math.abs(close - open);
      low = Math.min(open, close) - Math.max(body * 2.4, close * 0.012);
      high = Math.max(open, close) + close * 0.0015;
      volume *= 1.4;
    }
    if (i === lastIndex && shape.lastShape === "star") {
      const body = Math.abs(close - open) || close * 0.004;
      high = Math.max(open, close) + Math.max(body * 2.6, close * 0.013);
      low = Math.min(open, close) - close * 0.0015;
    }

    const time = Math.floor(nowMs / 1000 / barSeconds) * barSeconds - (lastIndex - i) * barSeconds;
    prices.push({
      time,
      open: round(open),
      high: round(Math.max(high, open, close)),
      low: round(Math.min(low, open, close)),
      close: round(close),
      volume: Math.round(volume),
    });
  }

  return normalizeCandles(prices);
}

function round(v: number): number {
  return Math.round(v * 100) / 100;
}

/** Small deterministic tick so the last bar moves between polls. */
export function applyLiveTick(candles: Candle[], symbol: string, nowMs = Date.now()): Candle[] {
  if (candles.length === 0) return candles;
  const bucket = Math.floor(nowMs / 15_000);
  const seed = hashString(`${symbol}:${bucket}`);
  const jitter = ((seed % 2000) / 2000 - 0.5) * 0.0016;
  const out = candles.slice();
  const last = { ...out[out.length - 1] };
  const close = round(last.close * (1 + jitter));
  last.close = close;
  last.high = round(Math.max(last.high, close));
  last.low = round(Math.min(last.low, close));
  last.volume = Math.round(last.volume * (1 + (seed % 100) / 2000));
  out[out.length - 1] = last;
  return out;
}

export function demoCandlesFor(meta: SymbolMeta, interval: Interval, limit = 300): Candle[] {
  const all = generateDemoCandles(meta, interval);
  return applyLiveTick(all.slice(-Math.max(limit, 120)), meta.symbol);
}
