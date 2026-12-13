"use client";

import { useState, useEffect, useCallback } from "react";
import { validMarketPrice } from "@/features/ai/buildAIContext";
import { normalizeSymbol } from "@/features/positions/aggregatePositions";

interface MarketPricesState {
    prices: Record<string, number | null>;
    loading: boolean;
    lastUpdated: Date | null;
    error: boolean;
    refetch: () => void;
}

const REFRESH_INTERVAL_MS = 60_000;

/** Fetch every symbol in batches matching the route's 20-symbol limit. */
export function useMarketPrices(symbols: string[]): MarketPricesState {
    const symbolsKey = JSON.stringify([...new Set(symbols.filter(Boolean))].sort());
    const [refreshTick, setRefreshTick] = useState(0);
    const [state, setState] = useState<Omit<MarketPricesState, "refetch"> & { key: string }>({
        key: "", prices: {}, loading: false, lastUpdated: null, error: false,
    });

    const refetch = useCallback(() => {
        setRefreshTick((t) => t + 1);
    }, []);

    useEffect(() => {
        const syms: string[] = JSON.parse(symbolsKey);
        if (syms.length === 0) return;
        const controller = new AbortController();
        let pending = false;
        const fetchPrices = async () => {
            if (pending) return;
            pending = true;
            setState((previous) => ({ ...previous, loading: true }));
            try {
                const batches: string[][] = [];
                for (let i = 0; i < syms.length; i += 20) batches.push(syms.slice(i, i + 20));
                const results = await Promise.all(batches.map(async (batch) => {
                    try {
                        const res = await fetch(`/api/market-price?symbols=${encodeURIComponent(batch.join(","))}`, {
                            signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]),
                        });
                        if (!res.ok) return {};
                        return await res.json() as Record<string, unknown>;
                    } catch {
                        return {};
                    }
                }));
                if (controller.signal.aborted) return;
                const received = Object.fromEntries(Object.entries(Object.assign({}, ...results)).map(([symbol, price]) => [normalizeSymbol(symbol), price]));
                const prices = Object.fromEntries(syms.map((symbol) => [symbol, validMarketPrice(received[normalizeSymbol(symbol)])]));
                const hasAnyValidPrice = Object.values(prices).some((price) => price !== null);
                setState({
                    key: symbolsKey,
                    prices,
                    loading: false,
                    lastUpdated: hasAnyValidPrice ? new Date() : null,
                    error: Object.values(prices).some((price) => price === null),
                });
            } finally {
                pending = false;
            }
        };
        void fetchPrices();
        const interval = setInterval(() => void fetchPrices(), REFRESH_INTERVAL_MS);
        return () => { controller.abort(); clearInterval(interval); };
    }, [symbolsKey, refreshTick]);

    // Never expose quotes/lastUpdated from a different symbol set while its
    // initial request is pending. Failed refreshes replace stale marks with null.
    if (symbolsKey === "[]") return { prices: {}, loading: false, lastUpdated: null, error: false, refetch };
    if (state.key !== symbolsKey) return { prices: {}, loading: true, lastUpdated: null, error: false, refetch };
    return { ...state, refetch };
}
