import { INTERVALS } from "@/lib/types";
import type { Interval, StrategyId, StrategyWeightConfig } from "@/lib/types";

const STRATEGY_IDS: StrategyId[] = [
  "trend-pullback",
  "breakout-volume",
  "mean-reversion",
  "relative-strength",
];

export function parseInterval(value: string | null): Interval {
  if (value && (INTERVALS as string[]).includes(value)) return value as Interval;
  return "1D";
}

export function parseSymbol(value: string | null): string | null {
  if (!value) return null;
  const clean = value.trim().toUpperCase();
  if (!/^[A-Z][A-Z.\-]{0,7}$/.test(clean)) return null;
  return clean;
}

export function parseLimit(value: string | null, fallback = 12, max = 60): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(Math.floor(parsed), max);
}

/**
 * Weights arrive as `weights=trend-pullback:1.2,breakout-volume:0.8`.
 * Unknown keys are ignored; values are clamped to 0..2.
 */
export function parseWeights(value: string | null): StrategyWeightConfig | undefined {
  if (!value) return undefined;
  const weights: StrategyWeightConfig = {
    "trend-pullback": 1,
    "breakout-volume": 1,
    "mean-reversion": 1,
    "relative-strength": 1,
  };
  let found = false;
  for (const pair of value.split(",")) {
    const [rawId, rawWeight] = pair.split(":");
    if (!rawId || !rawWeight) continue;
    const id = STRATEGY_IDS.find((candidate) => candidate === rawId.trim());
    const weight = Number(rawWeight);
    if (!id || !Number.isFinite(weight)) continue;
    weights[id] = Math.max(0, Math.min(2, weight));
    found = true;
  }
  return found ? weights : undefined;
}

export function serializeWeights(weights: StrategyWeightConfig): string {
  return STRATEGY_IDS.map((id) => `${id}:${weights[id].toFixed(1)}`).join(",");
}
