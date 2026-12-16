import type { Locale } from "./provider";

const DELAY_DE: Record<string, string> = {
  "Public feed · may be delayed ~15 min": "Öffentlicher Feed · evtl. ~15 Min. verzögert",
  Simulated: "Simuliert",
  "Simulated (fallback)": "Simuliert (Ersatz)",
  "Real-time (IEX venue)": "Echtzeit (IEX-Handelsplatz)",
  "Real-time": "Echtzeit",
  "Delayed ~15 min": "~15 Min. verzögert",
  "End-of-day": "Tagesende",
  "15-min delayed": "15 Min. verzögert",
  "Free plan · 15-min delayed": "Free-Tarif · 15 Min. verzögert",
  "Free plan · end-of-day": "Free-Tarif · Tagesende",
};

/** Translate the provider freshness label for display; unknown text is kept. */
export function delayLabel(delay: string, locale: Locale): string {
  if (locale === "en") return delay;
  return DELAY_DE[delay] ?? delay;
}

const INTERVAL_DE: Record<string, string> = {
  "15 min": "15 Min",
  "1 hour": "1 Stunde",
  "4 hours": "4 Stunden",
  "1 day": "1 Tag",
  "1 week": "1 Woche",
};

export function intervalLabelLocalized(label: string, locale: Locale): string {
  if (locale === "en") return label;
  return INTERVAL_DE[label] ?? label;
}

const MODE_DE: Record<string, string> = {
  "Live API": "Live-API",
  "Demo fallback": "Demo-Ersatz",
  "Demo stream": "Demo-Stream",
};

export function modeLabel(mode: string, locale: Locale): string {
  if (locale === "en") return mode;
  return MODE_DE[mode] ?? mode;
}

const COVERAGE_DE: Record<string, string> = {
  "No key needed. Unofficial chart endpoint without SLA: day, week and intraday bars for US tickers. Private testing only; add a vendor key for production.":
    "Kein Key nötig. Inoffizieller Chart-Endpunkt ohne SLA: Tages-, Wochen- und Intraday-Kerzen für US-Ticker. Nur für private Tests; für den Produktivbetrieb einen Anbieter-Key ergänzen.",
  "Deterministic synthetic OHLCV per symbol and interval. Not real prices.":
    "Deterministische synthetische OHLCV je Symbol und Zeitrahmen. Keine echten Kurse.",
};

const NOTE_DE: Record<string, string> = {
  "public feed · no key needed, unofficial endpoint for private testing":
    "Öffentlicher Feed · kein Key nötig, inoffizieller Endpunkt für private Tests",
  "No market data source configured · synthetic demo stream":
    "Keine Marktdatenquelle konfiguriert · synthetischer Demo-Stream",
};

export function coverageLabel(text: string | undefined, locale: Locale): string {
  if (!text) return "—";
  if (locale === "en") return text;
  return COVERAGE_DE[text] ?? text;
}

export function noteLabel(text: string | undefined, locale: Locale): string {
  if (!text) return "";
  if (locale === "en") return text;
  const direct = NOTE_DE[text];
  if (direct) return direct;
  const match = text.match(/^(\w+) live API · key read server-side$/);
  if (match) return `${match[1]} Live-API · Key wird serverseitig gelesen`;
  return text;
}
