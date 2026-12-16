/**
 * German rendering of engine output.
 *
 * The engine works in English; this module translates the visible strings for
 * German mode. Labels use exact dictionaries, details use a phrase pass, and
 * thesis/risk lines are rebuilt so the numbers stay untouched.
 */
import type { Fundamentals } from "@/lib/fundamentals";
import { fundamentalAdjustment } from "@/lib/fundamentals";
import type { MacroSnapshot, SignalResult } from "@/lib/types";
import { macroAdjustment } from "@/lib/macro";
import type { Locale } from "./provider";

const SETUP_DE: Record<string, string> = {
  "Trend pullback": "Trend-Rückzug",
  "Structure break": "Strukturbruch",
  "Breakout + volume": "Ausbruch + Volumen",
  "Breakdown + volume": "Ausbruch nach unten",
  "Oversold reversal": "Überverkauft, Wende",
  "Exhaustion / fade": "Erschöpfung / Fade",
  "RS momentum": "Relative Stärke",
  "RS weakness": "Relative Schwäche",
};

const STRATEGY_DE: Record<string, { name: string; short: string; blurb: string }> = {
  "trend-pullback": {
    name: "Trend-Rückzug und Struktur-Fortsetzung",
    short: "Trend-Rückzug",
    blurb:
      "Rückzug an die dynamische Unterstützung kaufen, solange höhere Tiefs halten; Ausstieg bei Strukturverlust.",
  },
  "breakout-volume": {
    name: "Ausbruch mit Volumenausweitung",
    short: "Ausbruch",
    blurb: "Ausbruch aus der Range nach oben oder unten, bestätigt durch überdurchschnittliches Volumen.",
  },
  "mean-reversion": {
    name: "Mean Reversion / Erschöpfung",
    short: "Mean Reversion",
    blurb: "Übertriebene Bewegungen an statistischen Extremen mit Wendesignal handeln.",
  },
  "relative-strength": {
    name: "Relative Stärke / Katalyst",
    short: "RS + Katalyst",
    blurb: "Stärke gegenüber dem S&P 500 plus Nachrichten- und Gewinnimpulse.",
  },
};

const LABELS_DE: Record<string, string> = {
  "Bullish MA stack (20 > 50 > 200)": "Bullischer Gleitender-Durchschnitt-Stack (20 > 50 > 200)",
  "Bearish MA stack (20 < 50 < 200)": "Bärischer Gleitender-Durchschnitt-Stack (20 < 50 < 200)",
  "Price above the 50-EMA": "Kurs über der 50-EMA",
  "Price below the 50-EMA": "Kurs unter der 50-EMA",
  "Pullback into dynamic support": "Rückzug an die dynamische Unterstützung",
  "Bounce into dynamic resistance": "Erholung an den dynamischen Widerstand",
  "Higher lows / uptrend intact": "Höhere Tiefs / Aufwärtstrend intakt",
  "Lower highs / downtrend intact": "Tiefere Hochs / Abwärtstrend intakt",
  "RSI reset but not broken (38-66)": "RSI zurückgesetzt, aber nicht gebrochen (38-66)",
  "RSI weak and rolling over": "RSI schwach und dreht ab",
  "Volume dry-up on the pullback": "Volumen trocknet beim Rückzug aus",
  "Volume dry-up on the bounce": "Volumen trocknet bei der Erholung aus",
  "Close above 20-bar resistance": "Schluss über dem Widerstand der letzten 20 Bars",
  "Close below 20-bar support": "Schluss unter der Unterstützung der letzten 20 Bars",
  "Relative volume >= 1.45x": "Relatives Volumen ≥ 1,45×",
  "Base compression before the break": "Basis-Kompression vor dem Ausbruch",
  "Range compression before the break": "Range-Kompression vor dem Ausbruch",
  "Close in the top 40% of the bar": "Schluss im oberen 40 % der Kerze",
  "Close in the bottom 40% of the bar": "Schluss im unteren 40 % der Kerze",
  "Volume above 20-bar average": "Volumen über dem 20-Bar-Durchschnitt",
  "Not overextended (<10% above EMA20)": "Nicht überdehnt (<10 % über EMA20)",
  "Not overextended (<10% below EMA20)": "Nicht überdehnt (<10 % unter EMA20)",
  "RSI stretched below 34": "RSI überdehnt unter 34",
  "RSI stretched above 72": "RSI überdehnt über 72",
  "Price tagged the lower Bollinger Band": "Kurs am unteren Bollinger-Band",
  "Price tagged the upper Bollinger Band": "Kurs am oberen Bollinger-Band",
  "RSI turning up (reversal trigger)": "RSI dreht nach oben (Wendesignal)",
  "RSI rolling over (fade trigger)": "RSI dreht ab (Fade-Signal)",
  "Bullish reversal candle": "Bullische Umkehrkerze",
  "Bearish reversal candle": "Bärische Umkehrkerze",
  "Long-term trend context intact": "Langfristiger Trendkontext intakt",
  "Elevated volatility (ATR > 2%)": "Erhöhte Volatilität (ATR > 2 %)",
  "No fresh 20-bar low on the latest bar": "Kein neues 20-Bar-Tief in der letzten Kerze",
  "No fresh 20-bar high on the latest bar": "Kein neues 20-Bar-Hoch in der letzten Kerze",
  "Price extended > 5% above EMA20": "Kurs mehr als 5 % über EMA20",
  "20-bar outperformance vs SPY > 2.5%": "20-Bar-Outperformance vs. SPY > 2,5 %",
  "20-bar underperformance vs SPY > 2.5%": "20-Bar-Underperformance vs. SPY > 2,5 %",
  "Within 6% of the range high": "Innerhalb von 6 % des Range-Hochs",
  "Deep in the lower part of the range": "Tief in der unteren Hälfte der Range",
  "Positive 5-bar momentum": "Positives 5-Bar-Momentum",
  "Negative 5-bar momentum": "Negatives 5-Bar-Momentum",
  "Positive news / catalyst tone": "Positive Nachrichtenlage / Katalyst",
  "Negative news / catalyst tone": "Negative Nachrichtenlage / Katalyst",
  "Short-term relative strength positive": "Kurzfristige relative Stärke positiv",
  "Short-term relative weakness": "Kurzfristige relative Schwäche",
};

const PATTERNS_DE: Record<string, { label: string; detail: string }> = {
  "Breakout from range": { label: "Ausbruch aus der Range", detail: "" },
  "Range breakdown": { label: "Ausbruch nach unten", detail: "" },
  "Bullish engulfing": { label: "Bullische Engulfing-Kerze", detail: "" },
  "Bearish engulfing": { label: "Bärische Engulfing-Kerze", detail: "" },
  "Hammer / rejection": { label: "Hammer / Abweisung", detail: "" },
  "Shooting star / fade": { label: "Shooting Star / Fade", detail: "" },
  "Bullish RSI divergence": { label: "Bullische RSI-Divergenz", detail: "" },
  "Bearish RSI divergence": { label: "Bärische RSI-Divergenz", detail: "" },
  "Trend continuation": { label: "Trend-Fortsetzung", detail: "" },
  "EMA20 loss": { label: "EMA20 verloren", detail: "" },
  "Oversold flush": { label: "Überverkaufter Ausverkauf", detail: "" },
};

const STRUCTURE_DE: Record<string, string> = {
  "Uptrend · higher lows": "Aufwärtstrend · höhere Tiefs",
  "Uptrend · HH/HL intact": "Aufwärtstrend · HH/HL intakt",
  "Downtrend · lower highs": "Abwärtstrend · tiefere Hochs",
  "Downtrend · LH/LL intact": "Abwärtstrend · LH/LL intakt",
  "Range / no clear structure": "Range / keine klare Struktur",
};

const SUMMARY_DE: Record<string, string> = {
  "Trend intact, price reset into the 20-EMA with lower volume.":
    "Trend intakt, Kurs hat sich mit geringerem Volumen an die 20-EMA zurückgezogen.",
  "Trend structure not aligned for a continuation entry.":
    "Trendstruktur passt nicht für einen Fortsetzungs-Einstieg.",
  "Downtrend intact, price bouncing into the 20-EMA on weak volume.":
    "Abwärtstrend intakt, Kurs erholt sich mit schwachem Volumen an die 20-EMA.",
  "Trend structure not aligned for a short or trim.":
    "Trendstruktur passt nicht für Short oder Reduktion.",
  "No volume-confirmed breakout yet.": "Noch kein volumenbestätigter Ausbruch.",
  "No volume-confirmed breakdown yet.": "Noch kein volumenbestätigter Ausbruch nach unten.",
  "Oversold flush is losing momentum - first reversal trigger fired.":
    "Der überverkaufte Ausverkauf verliert an Kraft – erstes Wendesignal ausgelöst.",
  "No exhausted downside condition.": "Keine erschöpfte Abwärtsbewegung.",
  "Overbought extension is fading - exhaustion trigger fired.":
    "Die überkaufte Ausdehnung lässt nach – Erschöpfungssignal ausgelöst.",
  "No exhausted upside condition.": "Keine erschöpfte Aufwärtsbewegung.",
  "No clear leadership versus the benchmark.": "Keine klare Führung gegenüber dem Benchmark.",
  "No clear relative weakness versus the benchmark.":
    "Keine klare relative Schwäche gegenüber dem Benchmark.",
};

const INVALIDATION_DE: Array<[RegExp, string]> = [
  [/^A close back above the range floor (.+) is a failed breakdown\.$/, "Ein Schluss zurück über den Range-Boden von $1 ist ein gescheiterter Ausbruch nach unten."],
  [/^A close back inside the base below (.+) is a failed breakout\.$/, "Ein Schluss zurück in die Basis unter $1 ist ein gescheiterter Ausbruch."],
  [/^A new high above (.+) means the move is not exhausted\.$/, "Ein neues Hoch über $1 bedeutet, die Bewegung ist nicht erschöpft."],
  [/^Close above (.+) reclaims the broken structure and voids the trim\.$/, "Ein Schluss über $1 holt die gebrochene Struktur zurück und hebt die Reduktion auf."],
  [/^Close below (.+) breaks the EMA structure and voids the continuation\.$/, "Ein Schluss unter $1 bricht die EMA-Struktur und hebt die Fortsetzung auf."],
  [/^New low below (.+) means the flush is not exhausted\.$/, "Ein neues Tief unter $1 bedeutet, der Ausverkauf ist nicht erschöpft."],
  [/^Relative strength fails if price closes below (.+)\.$/, "Die relative Stärke scheitert, wenn der Kurs unter $1 schließt."],
  [/^Relative weakness fails if price closes above (.+)\.$/, "Die relative Schwäche scheitert, wenn der Kurs über $1 schließt."],
];

/** Word-level pass for detail strings; numbers and tickers stay as they are. */
function detailDe(text: string): string {
  return text
    .replace(/ from EMA/g, " von EMA")
    .replace(/ from the range high/g, " vom Range-Hoch")
    .replace(/ vs /g, " vs. ")
    .replace(/ prior /g, " zuvor ")
    .replace(/\(prior /g, "(zuvor ")
    .replace(/Close location/g, "Schlusslage")
    .replace(/Lower band/g, "Unteres Band")
    .replace(/Upper band/g, "Oberes Band")
    .replace(/Close /g, "Schluss ")
    .replace(/Range \/ no clear structure/g, "Range / keine klare Struktur")
    .replace(/Uptrend · HH\/HL intact/g, "Aufwärtstrend · HH/HL intakt")
    .replace(/Uptrend · higher lows/g, "Aufwärtstrend · höhere Tiefs")
    .replace(/Downtrend · LH\/LL intact/g, "Abwärtstrend · LH/LL intakt")
    .replace(/Downtrend · lower highs/g, "Abwärtstrend · tiefere Hochs")
    .replace(/bar range tight versus ATR/g, "Bars Range eng gegenüber ATR")
    .replace(/bar volume vs /g, "Bars Volumen vs. ")
    .replace(/bar average/g, "Bar-Durchschnitt")
    .replace(/bar return/g, "Bar-Rendite")
    .replace(/bar spread/g, "Bar-Spread")
    .replace(/bar high/g, "Bar-Hoch")
    .replace(/bar low/g, "Bar-Tief")
    .replace(/bar RSI high/g, "Bar-RSI-Hoch")
    .replace(/bar RSI low/g, "Bar-RSI-Tief")
    .replace(/Latest low holds above the prior /g, "Das letzte Tief hält über dem vorherigen ")
    .replace(/Latest high fails to extend the prior /g, "Das letzte Hoch verlängert die bisherige ")
    .replace(/ floor/g, " Boden")
    .replace(/ ceiling/g, " Decke")
    .replace(/resistance/g, "Widerstand")
    .replace(/support/g, "Unterstützung")
    .replace(/Distance to EMA/g, "Abstand zur EMA")
    .replace(/Sentiment /g, "Stimmung ")
    .replace(/ over /g, " bei ")
    .replace(/ headlines/g, " Schlagzeilen")
    .replace(/Bar volume \/ /g, "Kerzenvolumen / ")
    .replace(/ avg /g, " Ø ")
    .replace(/Average/g, "Durchschnitt")
    .replace(/Price /g, "Kurs ");
}

function labelDe(label: string): string {
  const direct = LABELS_DE[label];
  if (direct) return direct;
  if (label.startsWith("Not confirmed: ")) {
    return `Nicht bestätigt: ${labelDe(label.slice("Not confirmed: ".length))}`;
  }
  // Risks use the lowercase label; compare without case.
  const lower = label.toLowerCase();
  const match = Object.keys(LABELS_DE).find((key) => key.toLowerCase() === lower);
  if (match) {
    const translated = LABELS_DE[match];
    return translated.charAt(0).toUpperCase() + translated.slice(1);
  }
  return label;
}

const THESIS_RE = /^Catalyst tone ([+-]?\d+) — (.*)$/;

function translateLine(line: string, locale: Locale): string {
  if (locale === "en") return line;
  const catalyst = line.match(THESIS_RE);
  if (catalyst) return `Katalystemperament ${catalyst[1]} — ${catalyst[2]}`;
  if (line.startsWith("Not confirmed: ")) {
    return `Nicht bestätigt: ${labelDe(line.slice("Not confirmed: ".length))}`;
  }
  const counter = line.match(/^(.+) \((bullish|bearish) counter-signal\)$/);
  if (counter) {
    const name = PATTERNS_DE[counter[1]]?.label ?? counter[1];
    return `${name} (${counter[2] === "bullish" ? "bullisches" : "bärisches"} Gegensignal)`;
  }
  if (line.startsWith("Fundamentals (SEC EDGAR") || line.startsWith("Macro backdrop")) {
    return line;
  }
  const split = line.split(" — ");
  if (split.length === 2) {
    const label = PATTERNS_DE[split[0]]?.label ?? labelDe(split[0]);
    return `${label} — ${detailDe(split[1])}`;
  }
  return line;
}

function invalidationDe(text: string): string {
  for (const [pattern, replacement] of INVALIDATION_DE) {
    if (pattern.test(text)) return text.replace(pattern, replacement);
  }
  return text;
}

function fundamentalsLine(f: Fundamentals, side: "buy" | "sell"): string {
  const pct = (v: number | null) => (v === null ? "n/a" : `${v > 0 ? "+" : ""}${v.toFixed(1)} %`);
  const margin = f.grossMarginPct === null ? "n/a" : `${f.grossMarginPct.toFixed(1)} %`;
  const shift = side === "buy" ? fundamentalAdjustment(f.score) : -fundamentalAdjustment(f.score);
  const effect = shift > 0 ? "stützt" : shift < 0 ? "belastet" : "stützt nicht";
  return `Fundamentaldaten (${f.source}, ${f.asOf ?? "letztes Quartal"}): Umsatz ${pct(
    f.revenueGrowthPct,
  )} YoY · EPS ${pct(f.epsGrowthPct)} · Bruttomarge ${margin} — ${effect} dieses ${
    side === "buy" ? "Kaufsignal" : "Verkaufssignal"
  }.`;
}

function macroLine(m: MacroSnapshot, side: "buy" | "sell"): string {
  const parts = [
    m.yield10y !== null ? `10Y ${m.yield10y.toFixed(2)} %` : null,
    m.inflationYoY !== null ? `CPI ${m.inflationYoY.toFixed(1)} % YoY` : null,
    m.vix !== null ? `VIX ${m.vix.toFixed(1)}` : null,
    `Regime ${m.regime}`,
  ].filter(Boolean);
  const shift = side === "buy" ? macroAdjustment(m.score) : -macroAdjustment(m.score);
  const effect = shift > 0 ? "stützt" : shift < 0 ? "belastet" : "ist neutral für";
  return `Makro (${parts.join(" · ")}): ${effect} dieses ${
    side === "buy" ? "Kaufsignal" : "Verkaufssignal"
  }.`;
}

export function strategyLabel(id: string, locale: Locale): string {
  const copy = STRATEGY_DE[id];
  if (!copy) return id;
  return locale === "de" ? copy.short : id;
}

export function localizeAnalysis(
  analysis: SignalResult,
  locale: Locale,
  extras?: { fundamentals?: Fundamentals | null; macro?: MacroSnapshot | null },
): SignalResult {
  if (locale === "en") return analysis;

  const side = analysis.side;
  const thesis = analysis.thesis.map((line) => {
    if (line.startsWith("Fundamentals (SEC EDGAR") && extras?.fundamentals?.source === "SEC EDGAR") {
      return fundamentalsLine(extras.fundamentals, side);
    }
    if (line.startsWith("Macro backdrop") && extras?.macro) {
      return macroLine(extras.macro, side);
    }
    return translateLine(line, locale);
  });
  const risks = analysis.risks.map((line) => {
    if (line.startsWith("Fundamentals (SEC EDGAR") && extras?.fundamentals?.source === "SEC EDGAR") {
      return fundamentalsLine(extras.fundamentals, side);
    }
    if (line.startsWith("Macro backdrop") && extras?.macro) {
      return macroLine(extras.macro, side);
    }
    return translateLine(line, locale);
  });

  return {
    ...analysis,
    setupLabel: SETUP_DE[analysis.setupLabel] ?? analysis.setupLabel,
    strategies: analysis.strategies.map((strategy) => {
      const copy = STRATEGY_DE[strategy.id];
      return {
        ...strategy,
        name: copy?.name ?? strategy.name,
        shortName: copy?.short ?? strategy.shortName,
        summary: SUMMARY_DE[strategy.summary] ?? strategy.summary,
        rules: strategy.rules.map((rule) => ({
          ...rule,
          label: labelDe(rule.label),
          detail: detailDe(rule.detail),
        })),
      };
    }),
    patterns: analysis.patterns.map((pattern) => ({
      ...pattern,
      label: PATTERNS_DE[pattern.label]?.label ?? pattern.label,
      detail: detailDe(pattern.detail),
    })),
    structure: {
      ...analysis.structure,
      label: STRUCTURE_DE[analysis.structure.label] ?? analysis.structure.label,
    },
    tradeSetup: {
      ...analysis.tradeSetup,
      invalidation: invalidationDe(analysis.tradeSetup.invalidation),
    },
    thesis,
    risks,
  };
}
