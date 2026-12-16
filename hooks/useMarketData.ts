"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  Candle,
  Interval,
  MacroSnapshot,
  SignalResult,
  SourcesResponse,
  StrategyWeightConfig,
  WatchlistResponse,
} from "@/lib/types";
import type { Fundamentals } from "@/lib/fundamentals";
import { FUNDAMENTALS_CACHE_TTL_MS } from "@/lib/fundamentals";
import { serializeWeights } from "@/lib/apiParams";
import { WATCHLIST_PARTS } from "@/lib/universe";

export interface WatchlistState {
  data: WatchlistResponse | null;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  refresh: () => void;
}

export function useWatchlist(
  interval: Interval,
  weights: StrategyWeightConfig,
  pollMs: number,
  enabled = true,
): WatchlistState {
  const [data, setData] = useState<WatchlistResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const hasData = useRef(false);
  const alive = useRef(true);
  const warmState = useRef({ running: false, nextAt: 0 });
  const weightKey = serializeWeights(weights);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const controller = new AbortController();

    const load = async () => {
      if (hasData.current) setRefreshing(true);
      try {
        const params = new URLSearchParams({ interval, weights: weightKey });
        // The scan runs in slices: each request stays inside the server's
        // outbound-request budget. Part 0 also carries the index tape.
        const parts: WatchlistResponse[] = [];
        for (let part = 0; part < WATCHLIST_PARTS; part += 1) {
          const res = await fetch(
            `/api/market/watchlist?${params.toString()}&part=${part}`,
            { cache: "no-store", signal: controller.signal },
          );
          if (!res.ok) throw new Error(`Watchlist request failed (${res.status})`);
          parts.push((await res.json()) as WatchlistResponse);
          if (cancelled) return;
        }
        const head = parts[0];
        const payload: WatchlistResponse = {
          ...head,
          buys: parts
            .flatMap((item) => item.buys)
            .sort((a, b) => b.score - a.score),
          sells: parts
            .flatMap((item) => item.sells)
            .sort((a, b) => b.score - a.score),
        };
        setData(payload);
        setError(null);
        hasData.current = true;
      } catch (err) {
        if (cancelled || (err instanceof DOMException && err.name === "AbortError")) return;
        setError(err instanceof Error ? err.message : "Market data unavailable");
      } finally {
        if (!cancelled) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    };

    void load();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, pollMs);

    return () => {
      cancelled = true;
      controller.abort();
      clearInterval(timer);
    };
  }, [interval, weightKey, pollMs, enabled, nonce]);

  // After the list is visible, fill the SEC fundamentals cache slice by slice
  // (each call stays inside the server's subrequest budget). Rows that still
  // lack fundamentals are retried later: after one minute when a slice failed,
  // otherwise only when the 8-hour cache TTL has passed.
  useEffect(() => {
    if (!enabled || !data) return;
    const rows = [...data.buys, ...data.sells];
    const missing = rows.some((row) => row.fundamentalScore === null);
    if (!missing) return;
    if (warmState.current.running || Date.now() < warmState.current.nextAt) return;

    warmState.current.running = true;
    void (async () => {
      let warmed = 0;
      let failed = 0;
      for (let part = 0; part < WATCHLIST_PARTS && alive.current; part += 1) {
        try {
          const res = await fetch(`/api/market/fundamentals/warm?part=${part}`, {
            method: "POST",
            cache: "no-store",
          });
          if (!res.ok) {
            failed += 1;
            continue;
          }
          const payload = (await res.json()) as { warmed?: string[]; failed?: string[] };
          warmed += payload.warmed?.length ?? 0;
          failed += payload.failed?.length ?? 0;
        } catch {
          failed += 1;
        }
      }
      warmState.current.running = false;
      if (!alive.current) return;
      warmState.current.nextAt = Date.now() + (failed > 0 ? 60_000 : FUNDAMENTALS_CACHE_TTL_MS);
      if (warmed > 0) refresh();
    })();
  }, [enabled, data, refresh]);

  return { data, loading, refreshing, error, refresh };
}

export interface DetailState {
  analysis: SignalResult | null;
  candles: Candle[];
  fundamentals: Fundamentals | null;
  macro: MacroSnapshot | null;
  loading: boolean;
  error: string | null;
}

export function useDetail(
  symbol: string | null,
  interval: Interval,
  weights: StrategyWeightConfig,
): DetailState {
  const [state, setState] = useState<DetailState>({
    analysis: null,
    candles: [],
    fundamentals: null,
    macro: null,
    loading: false,
    error: null,
  });
  const weightKey = serializeWeights(weights);

  useEffect(() => {
    if (!symbol) {
      setState({ analysis: null, candles: [], fundamentals: null, macro: null, loading: false, error: null });
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    setState((prev) => ({ ...prev, loading: true, error: null }));

    const load = async () => {
      try {
        const params = new URLSearchParams({
          symbol,
          interval,
          weights: weightKey,
        });
        const res = await fetch(`/api/market/detail?${params.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`Detail request failed (${res.status})`);
        const payload = (await res.json()) as {
          analysis: SignalResult;
          candles: Candle[];
          fundamentals: Fundamentals | null;
          macro: MacroSnapshot | null;
        };
        if (cancelled) return;
        setState({
          analysis: payload.analysis,
          candles: payload.candles,
          fundamentals: payload.fundamentals ?? null,
          macro: payload.macro ?? null,
          loading: false,
          error: null,
        });
      } catch (err) {
        if (cancelled || (err instanceof DOMException && err.name === "AbortError")) return;
        setState((prev) => ({
          ...prev,
          loading: false,
          error: err instanceof Error ? err.message : "Detail unavailable",
        }));
      }
    };

    void load();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [symbol, interval, weightKey]);

  return state;
}

export function useSources(symbol: string | null, enabled: boolean) {
  const [data, setData] = useState<SourcesResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!symbol || !enabled) return;
    let cancelled = false;
    const controller = new AbortController();
    setLoading(true);

    const load = async () => {
      try {
        const res = await fetch(
          `/api/sources/news?symbol=${encodeURIComponent(symbol)}&limit=14`,
          { cache: "no-store", signal: controller.signal },
        );
        if (!res.ok) throw new Error(`Sources request failed (${res.status})`);
        const payload = (await res.json()) as SourcesResponse;
        if (cancelled) return;
        setData(payload);
        setError(null);
      } catch (err) {
        if (cancelled || (err instanceof DOMException && err.name === "AbortError")) return;
        setError(err instanceof Error ? err.message : "Sources unavailable");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [symbol, enabled]);

  return { data, loading, error };
}
