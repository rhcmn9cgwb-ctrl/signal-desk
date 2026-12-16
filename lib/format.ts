import type { Interval, SignalSide } from "@/lib/types";

export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}

export function fmtPrice(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return "–";
  return value.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function fmtPct(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return "–";
  return `${value > 0 ? "+" : ""}${value.toFixed(digits)}%`;
}

export function fmtSigned(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return "–";
  return `${value > 0 ? "+" : ""}${value.toFixed(digits)}`;
}

export function fmtCompact(value: number): string {
  if (!Number.isFinite(value)) return "–";
  const abs = Math.abs(value);
  if (abs >= 1e9) return `${(value / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${(value / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${(value / 1e3).toFixed(0)}K`;
  return value.toFixed(0);
}

export function fmtClock(ts: number): string {
  return new Date(ts).toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

/** Human-readable duration, e.g. 556 -> "9 min 16 s". */
export function fmtDuration(totalSeconds: number): string {
  const seconds = Math.max(1, Math.round(totalSeconds));
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (minutes < 60) return rest === 0 ? `${minutes} min` : `${minutes} min ${rest} s`;
  const hours = Math.floor(minutes / 60);
  const restMinutes = minutes % 60;
  return restMinutes === 0 ? `${hours} h` : `${hours} h ${restMinutes} min`;
}

export function timeAgo(ts: number): string {
  const diff = Math.max(0, Date.now() - ts);
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function sideColor(side: SignalSide): string {
  return side === "buy" ? "text-bull" : "text-bear";
}

export function sideBg(side: SignalSide): string {
  return side === "buy"
    ? "bg-bull/10 text-bull border-bull/30"
    : "bg-bear/10 text-bear border-bear/30";
}

export function scoreColor(score: number): string {
  if (score >= 80) return "#089981";
  if (score >= 65) return "#26A69A";
  if (score >= 54) return "#F0A93B";
  return "#8B93A7";
}

export function scoreLabel(score: number): string {
  if (score >= 85) return "Very strong";
  if (score >= 72) return "Strong";
  if (score >= 62) return "Moderate";
  if (score >= 54) return "Weak";
  return "No signal";
}

export function intervalLabel(interval: Interval): string {
  switch (interval) {
    case "15m":
      return "15 min";
    case "1h":
      return "1 hour";
    case "4h":
      return "4 hours";
    case "1D":
      return "1 day";
    default:
      return "1 week";
  }
}

/** TradingView accepts 15 / 60 / 240 / D / W for the advanced chart widget. */
export function tradingViewInterval(interval: Interval): string {
  return interval === "1D" ? "D" : interval === "1W" ? "W" : interval.replace("m", "");
}

export function tvSymbol(exchange: string, symbol: string): string {
  const venue = exchange.toUpperCase().includes("NYSE") ? "NYSE" : "NASDAQ";
  return `${venue}:${symbol}`;
}

export function isIntraday(interval: Interval): boolean {
  return interval !== "1D" && interval !== "1W";
}

export function sentimentTone(score: number): string {
  if (score > 12) return "text-bull";
  if (score < -12) return "text-bear";
  return "text-muted";
}
