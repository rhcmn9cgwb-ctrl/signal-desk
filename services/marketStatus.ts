import type { MarketStatus } from "@/lib/types";

interface NyParts {
  weekday: string;
  hour: number;
  minute: number;
}

function newYorkParts(now: Date): NyParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    weekday: get("weekday"),
    hour: Number(get("hour")) % 24,
    minute: Number(get("minute")),
  };
}

export function getUsMarketStatus(now = new Date()): MarketStatus {
  const { weekday, hour, minute } = newYorkParts(now);
  const minutes = hour * 60 + minute;
  const isWeekend = weekday === "Sat" || weekday === "Sun";
  const openMin = 9 * 60 + 30;
  const closeMin = 16 * 60;
  const preMin = 4 * 60;
  const afterMin = 20 * 60;

  let session: MarketStatus["session"] = "closed";
  if (!isWeekend) {
    if (minutes >= preMin && minutes < openMin) session = "pre-market";
    else if (minutes >= openMin && minutes < closeMin) session = "regular";
    else if (minutes >= closeMin && minutes < afterMin) session = "after-hours";
  }

  const open = session === "regular";
  const label = isWeekend
    ? "US market closed · weekend"
    : session === "regular"
      ? "US market open"
      : session === "pre-market"
        ? "US pre-market"
        : session === "after-hours"
          ? "US after-hours"
          : "US market closed";

  let nextEvent = "Opens Mon 09:30 ET";
  if (!isWeekend) {
    if (session === "regular") {
      const left = closeMin - minutes;
      nextEvent = `Closes in ${Math.floor(left / 60)}h ${left % 60}m · 16:00 ET`;
    } else if (session === "pre-market") {
      const left = openMin - minutes;
      nextEvent = `Opens in ${Math.floor(left / 60)}h ${left % 60}m · 09:30 ET`;
    } else if (session === "after-hours") {
      nextEvent = "After-hours · closes 20:00 ET";
    } else if (minutes < preMin) {
      nextEvent = "Pre-market opens 04:00 ET";
    } else {
      nextEvent = "Opens tomorrow 09:30 ET";
    }
  }

  return { open, label, session, nextEvent, asOf: now.getTime() };
}
