"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import type { IndexQuote, Interval, MarketStatus, ProviderInfo } from "@/lib/types";
import { INTERVALS } from "@/lib/types";
import { cn, fmtClock, fmtPct, fmtPrice } from "@/lib/format";
import { useI18n } from "@/lib/i18n/provider";
import { delayLabel } from "@/lib/i18n/labels";
import { CloseIcon, RefreshIcon, SearchIcon, SettingsIcon } from "@/components/icons";

export function TopBar({
  market,
  indices,
  provider,
  query,
  onQuery,
  interval,
  onInterval,
  onOpenSettings,
  onRefresh,
  refreshing,
  lastUpdate,
}: {
  market: MarketStatus | null;
  indices: IndexQuote[];
  provider: ProviderInfo | null;
  query: string;
  onQuery: (value: string) => void;
  interval: Interval;
  onInterval: (value: Interval) => void;
  onOpenSettings: () => void;
  onRefresh: () => void;
  refreshing: boolean;
  lastUpdate: number | null;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const { locale, toggle, pick } = useI18n();

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      if (event.key === "/" && !typing) {
        event.preventDefault();
        inputRef.current?.focus();
      }
      if (event.key === "Escape" && document.activeElement === inputRef.current) {
        inputRef.current?.blur();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const mode = provider?.mode ?? "demo";
  const live = mode === "live";
  const sourceLabel = provider
    ? `${provider.source} · ${delayLabel(provider.delay, locale)}`
    : pick("Datenquelle lädt", "Data source loading");
  const badgeLabel =
    live ? "LIVE" : mode === "demo-fallback" ? "DEMO-ERSATZ" : "DEMO-DATEN";
  const badgeTitle = live
    ? `${sourceLabel} — ${provider?.note ?? "Live-Anbieter"}`
    : mode === "demo-fallback"
      ? pick(
          `Anbieter-Anfrage fehlgeschlagen, synthetische Kurse aktiv — ${provider?.note ?? ""}`,
          `Vendor request failed, synthetic prices in use — ${provider?.note ?? ""}`,
        )
      : pick(
          "Kein Anbieter-Key gesetzt: Diese Kurse sind synthetisch, keine echten Marktdaten.",
          "No vendor key configured: these prices are synthetic, not live market data.",
        );

  const sessionLabel = market
    ? market.session === "regular"
      ? pick("US offen", "US open")
      : market.session === "pre-market"
        ? pick("Vorbörse", "Pre-market")
        : market.session === "after-hours"
          ? pick("Nachbörse", "After-hours")
          : pick("US geschlossen", "US closed")
    : pick("Markt", "Market");

  return (
    <header className="sticky top-0 z-40 border-b border-hair bg-[#0B0E11]/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1800px] flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2">
        <Link href="/" className="flex shrink-0 items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded bg-accent/15 text-accent">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <path d="M3 17l5-6 4 4 5-8 4 5" />
            </svg>
          </span>
          <span className="leading-none">
            <span className="block text-sm font-semibold tracking-wide text-ink">SIGNAL DESK</span>
            <span className="block text-2xs text-faint">
              {pick("US-Aktien-Signale", "US equity signals")}
            </span>
          </span>
        </Link>

        <div
          className="hidden shrink-0 items-center gap-1.5 rounded border border-hair bg-panel px-2 py-1 sm:flex"
          title={market ? `${market.label} · ${market.nextEvent}` : pick("Marktstatus", "Market status")}
        >
          <span
            className={cn(
              "h-1.5 w-1.5 rounded-full",
              market?.open ? "bg-bull live-dot" : "bg-faint",
            )}
          />
          <span className="text-2xs font-medium uppercase tracking-wide text-muted">
            {sessionLabel}
          </span>
          {market && market.session === "regular" && (
            <span className="hidden text-2xs text-faint lg:inline">
              · {market.nextEvent.split("·")[0]}
            </span>
          )}
        </div>

        <div className="hidden items-center xl:flex">
          {indices.map((index) => (
            <div
              key={index.symbol}
              className="flex items-baseline gap-1.5 border-l border-hair px-2.5 first:border-l-0 first:pl-0"
            >
              <span className="text-2xs font-semibold tracking-wide text-muted">{index.symbol}</span>
              <span className="num text-xs text-ink">{fmtPrice(index.price)}</span>
              <span
                className={cn(
                  "num text-2xs font-medium",
                  index.changePct >= 0 ? "text-bull" : "text-bear",
                )}
              >
                {fmtPct(index.changePct)}
              </span>
            </div>
          ))}
        </div>

        <div className="order-3 ml-auto flex w-full min-w-0 items-center justify-end gap-2 md:order-none md:w-auto">
          <div className="relative min-w-0 w-full max-w-none md:w-56 md:max-w-[260px]">
            <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-faint">
              <SearchIcon />
            </span>
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => onQuery(event.target.value)}
              placeholder={pick("Ticker oder Name suchen", "Search ticker or name")}
              aria-label={pick("Watchlist durchsuchen", "Search watchlists")}
              className="h-7 w-full rounded border border-hair bg-panel pl-7 pr-14 text-xs text-ink placeholder:text-faint focus:border-accent/60 focus:outline-none"
            />
            {query ? (
              <button
                onClick={() => onQuery("")}
                aria-label={pick("Suche löschen", "Clear search")}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-faint hover:text-ink"
              >
                <CloseIcon width={12} height={12} />
              </button>
            ) : (
              <kbd className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 rounded border border-hair px-1 text-2xs text-faint">
                /
              </kbd>
            )}
          </div>

          <span
            className="hidden max-w-[260px] truncate text-2xs text-faint lg:inline"
            title={provider ? `${sourceLabel} — ${provider.note}` : pick("Datenquelle", "Data source")}
          >
            {sourceLabel}
          </span>

          <button
            onClick={onOpenSettings}
            title={badgeTitle}
            className={cn(
              "flex h-7 shrink-0 items-center gap-1.5 rounded border px-2 text-2xs font-semibold tracking-wide transition-colors",
              live
                ? "border-bull/40 bg-bull/10 text-bull"
                : mode === "demo-fallback"
                  ? "border-warn/40 bg-warn/10 text-warn"
                  : "border-accent/40 bg-accent/10 text-accent",
            )}
          >
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                live ? "bg-bull live-dot" : mode === "demo-fallback" ? "bg-warn" : "bg-accent",
              )}
            />
            {badgeLabel}
          </button>

          <button
            onClick={toggle}
            aria-label={pick("Auf Englisch umschalten", "Switch to German")}
            title={pick("Sprache: Deutsch (auf Englisch umschalten)", "Language: English (switch to German)")}
            className="flex h-7 shrink-0 items-center rounded border border-hair px-2 text-2xs font-semibold tracking-wide text-muted transition-colors hover:border-accent/50 hover:text-ink"
          >
            {locale === "de" ? "EN" : "DE"}
          </button>

          <button
            onClick={onRefresh}
            aria-label={pick("Watchlist aktualisieren", "Refresh watchlist")}
            title={lastUpdate ? `${pick("Letzte Aktualisierung", "Last update")} ${fmtClock(lastUpdate)}` : pick("Aktualisieren", "Refresh")}
            className="hidden h-7 w-7 shrink-0 items-center justify-center rounded border border-hair text-muted hover:border-hair hover:text-ink sm:flex"
          >
            <RefreshIcon className={cn(refreshing && "animate-spin")} />
          </button>

          <button
            onClick={onOpenSettings}
            aria-label={pick("Strategie- und Daten-Einstellungen öffnen", "Open strategy and data settings")}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-hair text-muted hover:text-ink"
          >
            <SettingsIcon />
          </button>
        </div>

        <div className="order-2 flex w-full items-center gap-2 md:order-none md:w-auto">
          <div className="flex overflow-hidden rounded border border-hair">
            {INTERVALS.map((item) => (
              <button
                key={item}
                onClick={() => onInterval(item)}
                aria-pressed={interval === item}
                className={cn(
                  "num px-2.5 py-1 text-2xs font-medium transition-colors",
                  interval === item
                    ? "bg-elevated text-ink"
                    : "bg-panel text-muted hover:bg-panelAlt hover:text-ink",
                )}
              >
                {item}
              </button>
            ))}
          </div>
          <span className="ml-auto text-2xs text-faint md:hidden">
            {lastUpdate
              ? `${pick("Aktualisiert", "Updated")} ${fmtClock(lastUpdate)}`
              : pick("Lädt …", "Loading…")}
          </span>
        </div>
      </div>
    </header>
  );
}
