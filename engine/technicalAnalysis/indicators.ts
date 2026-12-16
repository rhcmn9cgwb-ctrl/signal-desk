/**
 * Technical indicator primitives.
 * All functions are pure and operate on plain candle arrays.
 * They are deterministic and safe to unit-test without a network.
 */
import type { Candle } from "@/lib/types";

export function sma(values: number[], period: number): number[] {
  const out: number[] = [];
  let sum = 0;
  for (let i = 0; i < values.length; i += 1) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    out.push(i >= period - 1 ? sum / period : Number.NaN);
  }
  return out;
}

export function ema(values: number[], period: number): number[] {
  const out: number[] = [];
  if (values.length === 0) return out;
  const k = 2 / (period + 1);
  let prev = values[0];
  out.push(prev);
  for (let i = 1; i < values.length; i += 1) {
    prev = values[i] * k + prev * (1 - k);
    out.push(prev);
  }
  return out;
}

/** Wilder RSI. Returns NaN until enough samples exist. */
export function rsi(values: number[], period = 14): number[] {
  const out: number[] = new Array(values.length).fill(Number.NaN);
  if (values.length <= period) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i += 1) {
    const diff = values[i] - values[i - 1];
    if (diff >= 0) gain += diff;
    else loss -= diff;
  }
  let avgGain = gain / period;
  let avgLoss = loss / period;
  out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  for (let i = period + 1; i < values.length; i += 1) {
    const diff = values[i] - values[i - 1];
    const up = diff > 0 ? diff : 0;
    const down = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + up) / period;
    avgLoss = (avgLoss * (period - 1) + down) / period;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

export function macdSeries(
  values: number[],
  fast = 12,
  slow = 26,
  signalPeriod = 9,
): { macd: number[]; signal: number[]; histogram: number[] } {
  const fastEma = ema(values, fast);
  const slowEma = ema(values, slow);
  const macd = values.map((_, i) => fastEma[i] - slowEma[i]);
  const signal = ema(macd, signalPeriod);
  const histogram = macd.map((value, i) => value - signal[i]);
  return { macd, signal, histogram };
}

export function trueRanges(candles: Candle[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < candles.length; i += 1) {
    const c = candles[i];
    if (i === 0) {
      out.push(c.high - c.low);
      continue;
    }
    const prevClose = candles[i - 1].close;
    out.push(
      Math.max(c.high - c.low, Math.abs(c.high - prevClose), Math.abs(c.low - prevClose)),
    );
  }
  return out;
}

/** Wilder ATR. */
export function atr(candles: Candle[], period = 14): number[] {
  const tr = trueRanges(candles);
  const out: number[] = new Array(candles.length).fill(Number.NaN);
  if (candles.length < period) return out;
  let sum = 0;
  for (let i = 0; i < period; i += 1) sum += tr[i];
  let prev = sum / period;
  out[period - 1] = prev;
  for (let i = period; i < candles.length; i += 1) {
    prev = (prev * (period - 1) + tr[i]) / period;
    out[i] = prev;
  }
  return out;
}

export function bollinger(
  values: number[],
  period = 20,
  mult = 2,
): { upper: number[]; middle: number[]; lower: number[]; bandwidth: number[] } {
  const middle = sma(values, period);
  const upper: number[] = [];
  const lower: number[] = [];
  const bandwidth: number[] = [];
  for (let i = 0; i < values.length; i += 1) {
    if (i < period - 1 || Number.isNaN(middle[i])) {
      upper.push(Number.NaN);
      lower.push(Number.NaN);
      bandwidth.push(Number.NaN);
      continue;
    }
    let variance = 0;
    for (let j = i - period + 1; j <= i; j += 1) {
      variance += (values[j] - middle[i]) ** 2;
    }
    const sd = Math.sqrt(variance / period);
    upper.push(middle[i] + mult * sd);
    lower.push(middle[i] - mult * sd);
    bandwidth.push(middle[i] === 0 ? 0 : ((upper[i] - lower[i]) / middle[i]) * 100);
  }
  return { upper, middle, lower, bandwidth };
}

/** Session VWAP over the supplied bars (typical price * volume). */
export function vwap(candles: Candle[]): number | null {
  if (candles.length === 0) return null;
  let pv = 0;
  let vol = 0;
  for (const c of candles) {
    const typical = (c.high + c.low + c.close) / 3;
    pv += typical * c.volume;
    vol += c.volume;
  }
  return vol > 0 ? pv / vol : null;
}

/** Relative volume: last bar vs. the mean of the previous 20 bars. */
export function relativeVolume(candles: Candle[], lookback = 20): number {
  if (candles.length < lookback + 1) return 1;
  const slice = candles.slice(-lookback - 1, -1);
  const avg = slice.reduce((sum, c) => sum + c.volume, 0) / slice.length;
  if (avg <= 0) return 1;
  return candles[candles.length - 1].volume / avg;
}

export function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

export function stdev(values: number[]): number {
  if (values.length < 2) return 0;
  const m = mean(values);
  const variance = values.reduce((sum, v) => sum + (v - m) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

export function pctChange(from: number, to: number): number {
  if (from === 0) return 0;
  return ((to - from) / from) * 100;
}

export function last<T>(values: T[]): T | undefined {
  return values.length ? values[values.length - 1] : undefined;
}

export function lastFinite(values: number[]): number {
  for (let i = values.length - 1; i >= 0; i -= 1) {
    if (Number.isFinite(values[i])) return values[i];
  }
  return 0;
}
