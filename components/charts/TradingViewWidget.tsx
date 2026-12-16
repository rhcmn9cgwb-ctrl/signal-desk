"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { Interval } from "@/lib/types";
import { tradingViewInterval, tvSymbol } from "@/lib/format";

/**
 * Official TradingView Advanced Real-Time Chart embed.
 *
 * The widget runs inside TradingView's iframe, so custom price lines cannot be
 * injected from outside. Entry / stop / target levels live on the overlay
 * chart next to it (see SignalOverlayChart).
 */
export function TradingViewWidget({
  symbol,
  exchange,
  interval,
}: {
  symbol: string;
  exchange: string;
  interval: Interval;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const reactId = useId();
  const [failed, setFailed] = useState(false);
  const containerId = `tv-chart-${symbol}-${reactId.replace(/[:]/g, "")}`;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    setFailed(false);
    container.innerHTML = "";

    const widgetHost = document.createElement("div");
    widgetHost.className = "tradingview-widget-container__widget";
    widgetHost.style.height = "100%";
    widgetHost.style.width = "100%";
    container.appendChild(widgetHost);

    const script = document.createElement("script");
    script.src =
      "https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js";
    script.type = "text/javascript";
    script.async = true;
    script.innerHTML = JSON.stringify({
      autosize: true,
      symbol: tvSymbol(exchange, symbol),
      interval: tradingViewInterval(interval),
      timezone: "America/New_York",
      theme: "dark",
      style: "1",
      locale: "en",
      backgroundColor: "#131722",
      gridColor: "rgba(42, 46, 57, 0.45)",
      hide_top_toolbar: false,
      hide_legend: false,
      allow_symbol_change: false,
      save_image: false,
      calendar: false,
      hide_volume: false,
      support_host: "https://www.tradingview.com",
      container_id: containerId,
    });
    script.onerror = () => setFailed(true);
    container.appendChild(script);

    return () => {
      container.innerHTML = "";
    };
  }, [symbol, exchange, interval, containerId]);

  return (
    <div className="relative w-full overflow-hidden rounded-md border border-hair bg-panelAlt">
      <div
        id={containerId}
        ref={containerRef}
        className="tradingview-widget-container h-[400px] w-full"
      />
      {failed && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-panelAlt/95 px-6 text-center">
          <p className="text-sm text-muted">
            The TradingView widget could not load. Check the network connection.
          </p>
          <a
            href={`https://www.tradingview.com/chart/?symbol=${tvSymbol(exchange, symbol)}`}
            target="_blank"
            rel="noreferrer noopener"
            className="text-sm text-accent underline-offset-2 hover:underline"
          >
            Open {symbol} on TradingView
          </a>
        </div>
      )}
      <div className="flex items-center justify-between border-t border-hair bg-panel px-2 py-1 text-2xs text-faint">
        <span>Advanced chart · TradingView · real market data, may be delayed</span>
        <a
          href={`https://www.tradingview.com/chart/?symbol=${tvSymbol(exchange, symbol)}`}
          target="_blank"
          rel="noreferrer noopener"
          className="hover:text-ink"
        >
          Open full chart ↗
        </a>
      </div>
    </div>
  );
}
