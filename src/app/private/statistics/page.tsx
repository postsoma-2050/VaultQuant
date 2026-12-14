"use client";

import OdometerConditionalRendering from "@/components/statistics/OdometerConditionalRendering";
import { StatsGridPageOne } from "@/components/StatsGridPageOne";
import { StatsGridPageTwo } from "@/components/StatsGridPageTwo";
import { getOtherDataForGridPageTwo } from "@/features/statistics/getDataForDetails";
import {
    getAnalyticsCloses,
    getDataForSummaryChartGridPageOne,
    getOtherDataForGridPageOne,
} from "@/features/statistics/getDataForSummary";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { changeLocalCapital } from "@/redux/slices/statisticsSlice";
import { getCapital } from "@/server/actions/user";
import { useEffect, useState, useMemo, useCallback, useRef } from "react";
import { useMarketPrices } from "@/hooks/useMarketPrices";
import { getAnalyticsRange, type RangeKey } from "@/features/statistics/analyticsRange";

const RANGE_OPTIONS: { value: RangeKey; label: string }[] = [
    { value: "1M", label: "1M" },
    { value: "3M", label: "3M" },
    { value: "6M", label: "6M" },
    { value: "YTD", label: "YTD" },
    { value: "ALL", label: "All" },
];

function getRangeLabel(range: RangeKey) {
    if (range === "ALL") return "All time";
    if (range === "YTD") return "Year to date";
    return `Last ${range.slice(0, -1)} month${range === "1M" ? "" : "s"}`;
}

export default function Page() {
    const dispatch = useAppDispatch();
    const [start, setStart] = useState<string | undefined>();
    const [capitalStatus, setCapitalStatus] = useState<"loading" | "ready" | "error">("loading");
    const [isSwitchChartsActive, setIsSwitchChartsActive] = useState(false);
    const [range, setRange] = useState<RangeKey>("ALL");
    const [urlHydrated, setUrlHydrated] = useState(false);
    const hasHydratedUrl = useRef(false);

    useEffect(() => {
        if (typeof window === "undefined" || hasHydratedUrl.current) return;
        hasHydratedUrl.current = true;
        const params = new URLSearchParams(window.location.search);
        const viewParam = params.get("view");
        if (viewParam === "details") setIsSwitchChartsActive(true);
        else if (viewParam === "summary") setIsSwitchChartsActive(false);

        const rangeParam = params.get("range");
        if (rangeParam && RANGE_OPTIONS.some((opt) => opt.value === rangeParam)) {
            setRange(rangeParam as RangeKey);
        }
        setUrlHydrated(true);
    }, []);

    useEffect(() => {
        if (!urlHydrated || typeof window === "undefined") return;
        const params = new URLSearchParams(window.location.search);
        if (isSwitchChartsActive) params.set("view", "details");
        else params.delete("view");

        if (range !== "ALL") params.set("range", range);
        else params.delete("range");

        const qs = params.toString();
        const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
        window.history.replaceState(null, "", nextUrl);
    }, [urlHydrated, isSwitchChartsActive, range]);


    const allTrades = useAppSelector((state) => state.tradeRecords.listOfTrades);
    const filteredTrades = useAppSelector((state) => state.history.filteredTrades);
    // Analytics follow the symbol filter. Account Overview intentionally uses all dates.
    const trades = useMemo(() => filteredTrades ?? allTrades ?? [], [filteredTrades, allTrades]);
    const analyticsRange = useMemo(() => getAnalyticsRange(range), [range]);
    const rangeLabel = getRangeLabel(range);
    const localCapital = useAppSelector((state) => state.statistics?.capital);
    const startValueToUse = localCapital ?? start;

    // Get symbols for open positions to fetch live prices
    const openTrades = useMemo(() => {
        return (trades || []).filter(
            (t) => t.isActiveTrade !== false && (!t.closeDate || t.closeDate === "") && (parseFloat(String(t.quantity || "0")) || 0) > 0
        );
    }, [trades]);

    const openSymbols = useMemo(() => {
        return [...new Set(openTrades.map((t) => t.symbolName).filter(Boolean))];
    }, [openTrades]);

    const {
        prices,
        loading: pricesLoading,
        lastUpdated: pricesLastUpdated,
        error: pricesError,
    } = useMarketPrices(openSymbols);
    const quotesSettled =
        openSymbols.length === 0 ||
        (!pricesLoading && (pricesLastUpdated !== null || pricesError));

    // Live account overview calculations
    const accountOverview = useMemo(() => {
        const capitalNum = parseFloat(startValueToUse || "0") || 0;
        const netRealizedPnL = getAnalyticsCloses(trades).reduce((sum, close) => sum + close.result, 0);
        let totalUnrealizedPnL = 0;
        let openPositionExposure = 0;
        let pricedOpenLots = 0;
        let unpricedOpenLots = 0;

        for (const trade of trades || []) {
            const isOpen = trade.isActiveTrade !== false && (!trade.closeDate || trade.closeDate === "");
            if (isOpen) {
                const remainingQty = parseFloat(String(trade.quantity || "0")) || 0;

                if (remainingQty > 0) {
                    const entryPrice = parseFloat(String(trade.entryPrice || "0")) || 0;
                    const currentPrice =
                        prices[trade.symbolName] !== null &&
                        Number.isFinite(prices[trade.symbolName])
                            ? prices[trade.symbolName]
                            : null;

                    if (currentPrice !== null && !isNaN(entryPrice) && entryPrice > 0) {
                        const isSell = trade.positionType?.trim().toLowerCase() === "sell";
                        const pnl = (currentPrice - entryPrice) * remainingQty * (isSell ? -1 : 1);
                        totalUnrealizedPnL += pnl;
                        pricedOpenLots += 1;
                    } else if (quotesSettled) {
                        unpricedOpenLots += 1;
                    }

                    const priceForExposure = currentPrice !== null ? currentPrice : entryPrice;
                    const exposure = remainingQty * priceForExposure;
                    openPositionExposure += exposure;
                }
            }
        }

        const currentEquity = capitalNum + netRealizedPnL + totalUnrealizedPnL;
        const exposureMultiple = currentEquity > 0 ? openPositionExposure / currentEquity : 0;
        const unrealizedStatus: "ready" | "loading" | "unavailable" =
            openTrades.length === 0
                ? "ready"
                : !quotesSettled
                ? "loading"
                : pricedOpenLots === 0
                ? "unavailable"
                : "ready";

        return {
            startingCapital: capitalNum,
            currentEquity,
            netRealizedPnL,
            unrealizedPnL: totalUnrealizedPnL,
            openPositionExposure,
            exposureMultiple,
            unpricedOpenLots,
            unrealizedStatus,
        };
    }, [trades, openTrades.length, startValueToUse, prices, quotesSettled]);

    const tradingData = useMemo(
        () => getDataForSummaryChartGridPageOne(trades, startValueToUse, analyticsRange),
        [trades, startValueToUse, analyticsRange]
    );

    const otherData = useMemo(
        () => getOtherDataForGridPageOne(trades, analyticsRange),
        [trades, analyticsRange]
    );

    const fetchCapital = useCallback(async () => {
        setCapitalStatus("loading");
        try {
            const response = await getCapital();
            if (typeof response === "string") {
                setStart(response);
                dispatch(changeLocalCapital(response));
                setCapitalStatus("ready");
            } else if (response && typeof response === "object" && "error" in response) {
                setCapitalStatus("error");
            } else {
                setStart(undefined);
                setCapitalStatus("ready");
            }
        } catch {
            setCapitalStatus("error");
        } finally {
            // keep ready/error state
        }
    }, [dispatch]);

    useEffect(() => {
        fetchCapital();
    }, [fetchCapital]);

    const endValue = useMemo(() => {
        if (startValueToUse === undefined) return undefined;
        const reducedTotal = tradingData.reduce((sum, point) => sum + point.pnl, 0);
        return (Number(startValueToUse) + reducedTotal).toString();
    }, [startValueToUse, tradingData]);

    const otherDataPageTwo = useMemo(
        () => getOtherDataForGridPageTwo(trades, startValueToUse, analyticsRange),
        [trades, startValueToUse, analyticsRange]
    );
    const closedTradeCount = otherData.chartOne.allPositions;

    return (
        <div className="w-full max-w-none p-4 md:p-6 flex flex-col gap-6 bg-zinc-50/50 min-h-full">
            {/* Account Overview Metrics Grid */}
            <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                    <h1 className="text-2xl font-semibold text-zinc-900 tracking-tight text-balance">Statistics</h1>
                </div>
                {accountOverview.unpricedOpenLots > 0 && (
                    <p className="text-xs text-amber-800">
                        {accountOverview.unpricedOpenLots} open {accountOverview.unpricedOpenLots === 1 ? "lot has" : "lots have"} no live quote. Exposure includes cost estimates; unrealized P&amp;L excludes unpriced lots.
                    </p>
                )}
                <div className="mt-2">
                    {capitalStatus === "error" && startValueToUse === undefined ? (
                        <div role="alert" className="flex items-center justify-between rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
                            <span>Unable to load starting capital from local storage.</span>
                            <button
                                type="button"
                                onClick={fetchCapital}
                                className="font-semibold underline hover:text-rose-950"
                            >
                                Retry
                            </button>
                        </div>
                    ) : capitalStatus === "loading" && startValueToUse === undefined ? (
                        <div role="status" className="rounded-lg border border-zinc-200 bg-white px-4 py-6 text-xs text-zinc-500">
                            Loading account overview…
                        </div>
                    ) : (
                        <OdometerConditionalRendering
                            startingCapital={accountOverview.startingCapital}
                            currentEquity={accountOverview.currentEquity}
                            netRealizedPnL={accountOverview.netRealizedPnL}
                            unrealizedPnL={accountOverview.unrealizedPnL}
                            openPositionExposure={accountOverview.openPositionExposure}
                            exposureMultiple={accountOverview.exposureMultiple}
                            hasCapital={startValueToUse !== undefined}
                            unrealizedStatus={accountOverview.unrealizedStatus}
                        />
                    )}
                </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200/80 px-1 mt-2">
                <div className="flex gap-6">
                    <button
                        type="button"
                        onClick={() => setIsSwitchChartsActive(false)}
                        aria-pressed={!isSwitchChartsActive}
                        className={`pb-3 text-sm font-semibold transition-colors relative ${
                            !isSwitchChartsActive
                                ? "text-zinc-900 font-bold"
                                : "text-zinc-600 hover:text-zinc-900"
                        }`}
                    >
                        Summary
                        {!isSwitchChartsActive && (
                            <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-zinc-900 rounded-full animate-in fade-in duration-200" />
                        )}
                    </button>
                    <button
                        type="button"
                        onClick={() => setIsSwitchChartsActive(true)}
                        aria-pressed={isSwitchChartsActive}
                        className={`pb-3 text-sm font-semibold transition-colors relative ${
                            isSwitchChartsActive
                                ? "text-zinc-900 font-bold"
                                : "text-zinc-600 hover:text-zinc-900"
                        }`}
                    >
                        Details
                        {isSwitchChartsActive && (
                            <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-zinc-900 rounded-full animate-in fade-in duration-200" />
                        )}
                    </button>
                </div>
                <div className="mb-2 flex flex-wrap items-center gap-3">
                    <div>
                        <span className="text-xs text-zinc-600">
                            Analytics range <span className="font-medium text-zinc-900">{rangeLabel}</span>
                        </span>
                        <p className="text-xs text-zinc-500">Applies to the analytics below only.</p>
                    </div>
                    <div className="flex items-center rounded-lg border border-zinc-200 bg-white p-0.5" role="group" aria-label="Statistics period">
                        {RANGE_OPTIONS.map((option) => (
                            <button
                                key={option.value}
                                type="button"
                                onClick={() => setRange(option.value)}
                                aria-pressed={range === option.value}
                                className={`min-w-9 rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 ${
                                    range === option.value
                                        ? "bg-zinc-900 text-white"
                                        : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900"
                                }`}
                            >
                                {option.label}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {isSwitchChartsActive ? (
                <StatsGridPageTwo
                    start={startValueToUse}
                    end={endValue}
                    oterData={otherDataPageTwo}
                    closedTradeCount={closedTradeCount}
                    scopeLabel={rangeLabel}
                />
            ) : (
                <StatsGridPageOne
                    tradingData={tradingData}
                    otherData={otherData}
                    scopeLabel={rangeLabel}
                />
            )}
        </div>
    );
}
