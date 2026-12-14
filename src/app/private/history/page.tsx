"use client";

import { parseCalendarDate, sortTrades } from "@/features/history/sortTrades";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { requestFilterReset, setActiveTab } from "@/redux/slices/historyPageSlice";
import { Trades } from "@/types";
import { useMemo } from "react";

import { OpenTradesTable } from "@/components/history/OpenTradesTable";
import { CloseTradesTable } from "@/components/history/CloseTradesTable";


export default function Page() {
    const dispatch = useAppDispatch();
    const trades = useAppSelector((state) => state.tradeRecords.listOfTrades);
    const filteredTrades = useAppSelector(
        (state) => state.history.filteredTrades
    );

    const sortBy = useAppSelector((state) => state.history.sortBy);
    const timeframe = useAppSelector((state) => state.history.timeframe);

    const activeTab = useAppSelector((state) => state.history.activeTab);

    const tradesToSort = useMemo(
        () => filteredTrades || trades || [],
        [filteredTrades, trades]
    );

    const sortedTrades = useMemo(() => {
        return sortTrades({
            sortBy,
            timeframe: timeframe || "allHistory",
            tradesToSort,
        });
    }, [sortBy, timeframe, tradesToSort]);

    const hasActiveFilters = Boolean(
        sortBy ||
        (timeframe && timeframe !== "allHistory") ||
        (filteredTrades && trades && filteredTrades.length !== trades.length)
    );

    // A close date is sufficient for legacy rows. closeTime is optional.
    const closedTrades = useMemo(() => {
        const normalizedTrades = sortedTrades
            .filter((trade): trade is Trades & {
                closeDate: string;
                closeTime: string;
                result: string;
            } => Boolean(trade.closeDate && trade.closeDate !== ""))
            .map((trade) => ({
                ...trade,
                closeTime: trade.closeTime ?? "",
                result: trade.result ?? "",
            }));

        if (sortBy) return normalizedTrades;

        return normalizedTrades.sort((a, b) => {
            const dateDiff =
                (parseCalendarDate(b.closeDate)?.getTime() ?? 0) -
                (parseCalendarDate(a.closeDate)?.getTime() ?? 0);
            if (dateDiff !== 0) return dateDiff;

            return (b.closeTime || "").localeCompare(a.closeTime || "");
        });
    }, [sortedTrades, sortBy]);

    const total = useMemo(() => {
        return closedTrades.reduce((acc, trade) => acc + (Number(trade.result) || 0), 0);
    }, [closedTrades]);

    const openTrades = useMemo(() => {
        return sortedTrades.filter((trade) => {
            return !trade.closeDate || trade.closeDate === "";
        });
    }, [sortedTrades]);

    const resetQuickFilters = () => {
        dispatch(requestFilterReset());
    };

    if (trades === null) {
        return (
            <div role="status" aria-label="Loading trades" className="p-4 lg:p-6 w-full max-w-none bg-zinc-50/50 min-h-full space-y-4">
                <div className="h-8 w-56 animate-pulse rounded-md bg-zinc-200" />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {Array.from({ length: 3 }).map((_, idx) => (
                        <div key={idx} className="border border-zinc-200 rounded-lg p-4 bg-white space-y-2.5">
                            <div className="h-3.5 w-28 animate-pulse rounded bg-zinc-200" />
                            <div className="h-7 w-24 animate-pulse rounded bg-zinc-100" />
                        </div>
                    ))}
                </div>
                <div className="border border-zinc-200 rounded-lg bg-white divide-y divide-zinc-100">
                    {Array.from({ length: 5 }).map((_, idx) => (
                        <div key={idx} className="flex items-center justify-between px-4 py-3.5 gap-4">
                            <div className="h-4 w-32 animate-pulse rounded bg-zinc-100" />
                            <div className="h-4 w-24 animate-pulse rounded bg-zinc-100" />
                            <div className="h-4 w-20 animate-pulse rounded bg-zinc-100" />
                        </div>
                    ))}
                </div>
            </div>
        );
    }

    if (closedTrades.length === 0 && openTrades.length === 0) {
        return (
            <div className="p-4 lg:p-6 w-full max-w-none bg-zinc-50/50 min-h-full">
                <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 text-balance mb-4">
                    Positions &amp; Trade History
                </h1>
                <div className="flex items-center justify-center h-[52vh] w-full">
                    <div className="border border-zinc-200 rounded-lg p-8 text-center bg-white space-y-3">
                        <p className="text-zinc-800 font-medium">
                            {hasActiveFilters ? "No matching trades" : "No trades found"}
                        </p>
                        <p className="text-[13px] text-zinc-500">
                            {hasActiveFilters
                                ? "Adjust or clear your symbol, period, or date filters to see more trades."
                                : "Add or import trades from the calendar or sidebar to see your history."}
                        </p>
                        {hasActiveFilters && (
                            <button
                                type="button"
                                onClick={resetQuickFilters}
                                className="px-3 py-1.5 text-xs font-medium text-zinc-700 border border-zinc-200 rounded-md hover:bg-zinc-50"
                            >
                                Clear all filters
                            </button>
                        )}
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="p-4 lg:p-6 w-full max-w-none bg-zinc-50/50 min-h-full">
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 text-balance mb-3">
                Positions &amp; Trade History
            </h1>
            {activeTab === "openTrades" && (
                openTrades.length > 0 ? (
                    <OpenTradesTable trades={openTrades} />
                ) : (
                    <div className="flex items-center justify-center h-[52vh] w-full">
                        <div className="border border-zinc-200 rounded-lg p-8 text-center bg-white space-y-3">
                            <p className="text-zinc-800 font-medium">
                                {hasActiveFilters ? "No matching open trades" : "No open trades"}
                            </p>
                            <p className="text-[13px] text-zinc-500">
                                {hasActiveFilters
                                    ? "Adjust or clear the filters to see more trades."
                                    : "All your positions are currently closed."}
                            </p>
                            <div className="flex items-center justify-center gap-2 pt-1">
                                {hasActiveFilters && (
                                    <button
                                        type="button"
                                        onClick={resetQuickFilters}
                                        className="px-3 py-1.5 text-xs font-medium text-zinc-700 border border-zinc-200 rounded-md hover:bg-zinc-50"
                                    >
                                        Clear all filters
                                    </button>
                                )}
                                {closedTrades.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => dispatch(setActiveTab("closedTrades"))}
                                        className="px-3 py-1.5 text-xs font-medium text-white bg-zinc-900 rounded-md hover:bg-zinc-800"
                                    >
                                        View Closed ({closedTrades.length})
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                )
            )}

            {activeTab === "closedTrades" && (
                closedTrades.length > 0 ? (
                    <CloseTradesTable trades={closedTrades} total={total} />
                ) : (
                    <div className="flex items-center justify-center h-[52vh] w-full">
                        <div className="border border-zinc-200 rounded-lg p-8 text-center bg-white space-y-3">
                            <p className="text-zinc-800 font-medium">
                                {hasActiveFilters ? "No matching closed trades" : "No closed trades"}
                            </p>
                            <p className="text-[13px] text-zinc-500">
                                {hasActiveFilters
                                    ? "Adjust or clear the filters to see more trades."
                                    : "Complete some trades to see your realized results."}
                            </p>
                            <div className="flex items-center justify-center gap-2 pt-1">
                                {hasActiveFilters && (
                                    <button
                                        type="button"
                                        onClick={resetQuickFilters}
                                        className="px-3 py-1.5 text-xs font-medium text-zinc-700 border border-zinc-200 rounded-md hover:bg-zinc-50"
                                    >
                                        Clear all filters
                                    </button>
                                )}
                                {openTrades.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => dispatch(setActiveTab("openTrades"))}
                                        className="px-3 py-1.5 text-xs font-medium text-white bg-zinc-900 rounded-md hover:bg-zinc-800"
                                    >
                                        View Open ({openTrades.length})
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                )
            )}
        </div>
    );
}
