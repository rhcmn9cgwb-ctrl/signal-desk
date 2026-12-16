/**
 * Free-plan budgeting for market data vendors.
 *
 * One watchlist refresh loads every universe symbol plus the index tape, so the
 * cache TTL and the browser poll interval must follow the vendor's published
 * limits. Otherwise Twelve Data (8 credits/min) or Tiingo (50 requests/hour)
 * answer with 429 and the app drops to demo data right away.
 *
 * This module only holds pure maths plus a small rolling-window counter, so it
 * is safe to use from tests without network access.
 */
import { BENCHMARKS, UNIVERSE } from "@/lib/universe";
import type { ProviderMeta, RateLimits } from "@/services/marketData/types";

/**
 * Vendor calls one watchlist refresh needs: all universe symbols plus the
 * benchmark / index symbols. SPY is shared by the relative-strength benchmark
 * and the index tape, so it counts once.
 */
export const CALLS_PER_REFRESH = UNIVERSE.length + BENCHMARKS.length;

/** Regular US session (09:30-16:00 ET) that a daily budget has to cover. */
const SESSION_HOURS = 6.5;

/** Never cache market bars for less than this, whatever the vendor allows. */
const MIN_TTL_SECONDS = 15;

/**
 * Cache TTL in seconds for the active provider.
 *
 * The vendor budget is spread over one refresh, so a full watchlist scan fits
 * inside the per-minute, per-hour and daily allowance. The daily part uses the
 * 6.5-hour session, not the whole calendar day. `MARKET_CACHE_TTL` is a floor:
 * a bigger automatic value wins so the plan limit is never exceeded.
 */
export function autoCacheTtlSeconds(meta: ProviderMeta, floorSeconds: number): number {
  const floor =
    Number.isFinite(floorSeconds) && floorSeconds > 0
      ? Math.max(floorSeconds, MIN_TTL_SECONDS)
      : MIN_TTL_SECONDS;
  const limits = meta.limits;
  if (!limits) return floor;

  const perMinute = limits.perMinute ? (CALLS_PER_REFRESH / limits.perMinute) * 60 : 0;
  const perHour = limits.perHour ? (CALLS_PER_REFRESH / limits.perHour) * 3600 : 0;
  const perDay = limits.perDay
    ? (CALLS_PER_REFRESH * SESSION_HOURS * 3600) / limits.perDay
    : 0;

  return Math.ceil(Math.max(floor, perMinute, perHour, perDay));
}

/** Poll just after the cache expires, so a poll is cheap and rarely old. */
export function pollMsForTtl(ttlSeconds: number): number {
  return Math.max(10_000, Math.round(ttlSeconds * 1000) + 2000);
}

interface Window {
  start: number;
  used: number;
}

const MINUTE_MS = 60_000;
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

/**
 * Rolling request counter for one vendor. `take()` returns false when the next
 * call would break the plan limit, so the caller can serve cached bars instead
 * of sending a request that ends in HTTP 429.
 */
export class RateGuard {
  private minute: Window = { start: 0, used: 0 };
  private hour: Window = { start: 0, used: 0 };
  private day: Window = { start: 0, used: 0 };

  constructor(private readonly limits?: RateLimits) {}

  private static roll(window: Window, now: number, span: number): void {
    if (now - window.start >= span) {
      window.start = now;
      window.used = 0;
    } else if (now < window.start) {
      window.start = now;
      window.used = 0;
    }
  }

  take(now = Date.now()): boolean {
    if (!this.limits) return true;
    RateGuard.roll(this.minute, now, MINUTE_MS);
    RateGuard.roll(this.hour, now, HOUR_MS);
    RateGuard.roll(this.day, now, DAY_MS);

    const { perMinute, perHour, perDay } = this.limits;
    if (perMinute !== undefined && this.minute.used >= perMinute) return false;
    if (perHour !== undefined && this.hour.used >= perHour) return false;
    if (perDay !== undefined && this.day.used >= perDay) return false;

    this.minute.used += 1;
    this.hour.used += 1;
    this.day.used += 1;
    return true;
  }

  /** Seconds until at least one more request is allowed. */
  waitSeconds(now = Date.now()): number {
    if (!this.limits) return 0;
    const { perMinute, perHour, perDay } = this.limits;
    const waits: number[] = [];
    if (perMinute !== undefined && this.minute.used >= perMinute) {
      waits.push((this.minute.start + MINUTE_MS - now) / 1000);
    }
    if (perHour !== undefined && this.hour.used >= perHour) {
      waits.push((this.hour.start + HOUR_MS - now) / 1000);
    }
    if (perDay !== undefined && this.day.used >= perDay) {
      waits.push((this.day.start + DAY_MS - now) / 1000);
    }
    if (waits.length === 0) return 0;
    return Math.max(1, Math.ceil(Math.min(...waits)));
  }
}
