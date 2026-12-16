"use client";

import type { NewsItem, SourcesResponse } from "@/lib/types";
import { useSources } from "@/hooks/useMarketData";
import { cn, fmtClock, sentimentTone, timeAgo } from "@/lib/format";
import { ExternalIcon } from "@/components/icons";
import { useI18n } from "@/lib/i18n/provider";

const CATEGORY_LABEL: Record<NewsItem["category"], string> = {
  news: "News",
  filings: "SEC-Filing",
  earnings: "Gewinne",
  analyst: "Analyst",
  social: "Social",
};

export function SourcesTab({ symbol }: { symbol: string }) {
  const { data, loading, error } = useSources(symbol, true);

  if (loading && !data) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 5 }).map((_, index) => (
          <div key={index} className="h-12 animate-pulse rounded border border-hair bg-panelAlt" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <p className="rounded border border-bear/30 bg-bear/10 px-3 py-2 text-xs text-bear">
        {error}
      </p>
    );
  }

  if (!data) return null;

  return <SourcesList data={data} />;
}

function SourcesList({ data }: { data: SourcesResponse }) {
  const { pick } = useI18n();
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded border border-hair bg-panelAlt/60 px-3 py-2">
        <div>
          <div className="text-2xs uppercase tracking-wide text-faint">
            {pick("Gesamtstimmung", "Aggregated tone")}
          </div>
          <div className={cn("num text-md font-semibold capitalize", sentimentTone(data.sentiment.score))}>
            {data.sentiment.label}{" "}
            <span className="text-xs font-normal">
              {data.sentiment.score > 0 ? "+" : ""}
              {data.sentiment.score}
            </span>
          </div>
        </div>
        <div className="num flex gap-3 text-2xs text-faint">
          <span>
            <span className="text-bull">{data.sentiment.positive}</span> {pick("positiv", "positive")}
          </span>
          <span>
            <span className="text-muted">{data.sentiment.neutral}</span> {pick("neutral", "neutral")}
          </span>
          <span>
            <span className="text-bear">{data.sentiment.negative}</span> {pick("negativ", "negative")}
          </span>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <span
            className={cn(
              "rounded border px-1.5 py-0.5 text-2xs font-semibold uppercase",
              data.mode === "live"
                ? "border-bull/40 bg-bull/10 text-bull"
                : "border-warn/40 bg-warn/10 text-warn",
            )}
          >
            {data.mode === "live" ? pick("Live-Feed", "Live feed") : pick("Demo-Feed", "Demo feed")}
          </span>
          <span className="text-2xs text-faint">
            {data.items.length} {pick("Einträge", "items")}
          </span>
        </div>
      </div>

      {data.mode === "demo" && (
        <p className="rounded border border-hair bg-panelAlt/40 px-3 py-2 text-2xs leading-relaxed text-faint">
          {pick(
            "Demo-Sammlung: Die Links öffnen die Suche des Herausgebers für diesen Ticker. Mit FINNHUB_API_KEY kommen zusätzliche Meldungen; SEC-Filings lädt die App automatisch aus EDGAR.",
            "Demo aggregation: links open the publisher's search result for this ticker. Add FINNHUB_API_KEY to stream live company news; SEC filings load from EDGAR automatically.",
          )}
        </p>
      )}

      <ul className="divide-y divide-hairSoft rounded border border-hair">
        {data.items.map((item) => (
          <li key={item.id} className="group px-3 py-2 transition-colors hover:bg-elevated/40">
            <div className="mb-0.5 flex flex-wrap items-center gap-1.5 text-2xs">
              <span className="rounded bg-elevated px-1.5 py-px font-medium text-muted">
                {CATEGORY_LABEL[item.category]}
              </span>
              <span className="font-medium text-muted">{item.source}</span>
              <span className="text-faint">· {timeAgo(item.publishedAt)}</span>
              <span className="hidden text-faint sm:inline">· {fmtClock(item.publishedAt)}</span>
              <span
                className={cn(
                  "ml-auto h-1.5 w-1.5 rounded-full",
                  item.sentiment > 12 ? "bg-bull" : item.sentiment < -12 ? "bg-bear" : "bg-faint",
                )}
                title={`${pick("Stimmung", "Sentiment")} ${item.sentiment}`}
              />
            </div>
            <a
              href={item.url}
              target="_blank"
              rel="noreferrer noopener"
              className="group/link inline-flex items-start gap-1 text-xs leading-snug text-ink hover:text-accent"
            >
              <span>{item.title}</span>
              <ExternalIcon
                width={11}
                height={11}
                className="mt-0.5 shrink-0 text-faint group-hover/link:text-accent"
              />
            </a>
            {item.summary && (
              <p className="mt-0.5 line-clamp-2 text-2xs leading-relaxed text-faint">
                {item.summary}
              </p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
