import type { StrategyWeightConfig } from "@/lib/types";

export type ChartMode = "overlay" | "tradingview";

export interface AppSettings {
  pollMs: number;
  weights: StrategyWeightConfig;
  defaultChart: ChartMode;
}

export const DEFAULT_SETTINGS: AppSettings = {
  pollMs: 20000,
  weights: {
    "trend-pullback": 1,
    "breakout-volume": 1,
    "mean-reversion": 1,
    "relative-strength": 1,
  },
  defaultChart: "overlay",
};

export const POLL_OPTIONS = [
  { value: 10000, label: "10 s" },
  { value: 20000, label: "20 s" },
  { value: 60000, label: "60 s" },
  { value: 300000, label: "5 min" },
];

const STORAGE_KEY = "signal-desk-settings-v1";

export function loadSettings(): AppSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      pollMs:
        POLL_OPTIONS.some((option) => option.value === parsed.pollMs)
          ? (parsed.pollMs as number)
          : DEFAULT_SETTINGS.pollMs,
      weights: { ...DEFAULT_SETTINGS.weights, ...(parsed.weights ?? {}) },
      defaultChart:
        parsed.defaultChart === "tradingview" || parsed.defaultChart === "overlay"
          ? parsed.defaultChart
          : DEFAULT_SETTINGS.defaultChart,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function persistSettings(settings: AppSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage can be blocked; settings stay in memory for the session.
  }
}
