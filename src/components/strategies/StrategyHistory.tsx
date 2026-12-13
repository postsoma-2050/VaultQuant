"use client";

import { useMemo } from "react";
import dayjs from "dayjs";

import { Strategy } from "@/types/strategies.types";
import { useAppSelector } from "@/redux/store";
import { getAnalyticsCloses } from "@/features/statistics/getDataForSummary";

interface StrategyHistoryProps {
    strategy: Strategy;
}

const currencyFormatter = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});

const formatSignedCurrency = (value: number): string => {
    if (!Number.isFinite(value) || Math.abs(value) < 0.005) {
        return "$0.00";
    }

    return `${value > 0 ? "+" : "-"}$${currencyFormatter.format(Math.abs(value))}`;
};

const formatQuantity = (value: number): string => {
    if (!Number.isFinite(value)) {
        return "0";
    }

    return Number(value.toPrecision(8)).toLocaleString("en-US", {
        maximumFractionDigits: 8,
    });
};

const formatCloseDate = (value: string): string => {
    const parsed = dayjs(value);
    return parsed.isValid() ? parsed.format("MMM D, YYYY") : value;
};

const formatCloseTime = (value?: string): string => value || "—";

const getPnlTone = (value: number): string => {
    if (value > 0) return "text-emerald-700";
    if (value < 0) return "text-rose-700";
    return "text-zinc-600";
};

export default function StrategyHistory({ strategy }: StrategyHistoryProps) {
    const allTrades = useAppSelector((state) => state.tradeRecords.listOfTrades);

    const closedEvents = useMemo(() => {
        const strategyTrades = (allTrades ?? []).filter(
            (trade) => trade.strategyId === strategy.id
        );
        return getAnalyticsCloses(strategyTrades)
            .map((close) => {
                const matchedEvent =
                    close.source === "event"
                        ? close.trade.closeEvents?.find((ev, idx) => (ev.id || `${close.trade.id}-event-${idx}`) === close.id)
                        : undefined;
                const qty = matchedEvent
                    ? Math.abs(
                          matchedEvent.quantityChange !== undefined
                              ? Number(matchedEvent.quantityChange)
                              : Number(matchedEvent.quantitySold || 0)
                      )
                    : Number(close.trade.quantitySold) || Number(close.trade.quantity) || 0;
                return {
                    ...close,
                    quantity: qty,
                };
            })
            .sort((a, b) => {
                const dateDiff = dayjs(b.date).valueOf() - dayjs(a.date).valueOf();
                if (dateDiff !== 0) return dateDiff;
                return (b.time || "").localeCompare(a.time || "");
            });
    }, [allTrades, strategy.id]);

    const metrics = useMemo(() => {
        let wins = 0;
        let grossProfit = 0;
        let grossLoss = 0;
        let totalRealizedPnl = 0;

        for (const ev of closedEvents) {
            const result = ev.result;
            totalRealizedPnl += result;

            if (result > 0) {
                wins += 1;
                grossProfit += result;
            } else if (result < 0) {
                grossLoss += Math.abs(result);
            }
        }

        const totalTrades = closedEvents.length;
        const winRate = totalTrades > 0 ? (wins / totalTrades) * 100 : 0;
        const profitFactor =
            grossLoss > 0
                ? grossProfit / grossLoss
                : null;
        const avgTradePnl = totalTrades > 0 ? totalRealizedPnl / totalTrades : 0;

        return {
            winRate,
            profitFactor,
            totalRealizedPnl,
            totalTrades,
            avgTradePnl,
        };
    }, [closedEvents]);

    const profitFactorLabel =
        metrics.totalTrades === 0
            ? "—"
            : metrics.profitFactor === null
                ? "No losses"
                : metrics.profitFactor.toFixed(2);

    const performanceMetrics = [
        {
            label: "Win Rate",
            value: metrics.totalTrades === 0 ? "—" : `${metrics.winRate.toFixed(1)}%`,
            valueClassName: metrics.totalTrades === 0 ? "text-zinc-500" : "text-zinc-900",
        },
        {
            label: "Profit Factor",
            value: profitFactorLabel,
            valueClassName:
                metrics.profitFactor === null
                    ? "text-zinc-500"
                    : metrics.profitFactor > 1
                        ? "text-emerald-700"
                        : metrics.profitFactor < 1
                            ? "text-rose-700"
                            : "text-zinc-700",
        },
        {
            label: "Realized P&L",
            value: metrics.totalTrades === 0 ? "—" : formatSignedCurrency(metrics.totalRealizedPnl),
            valueClassName: metrics.totalTrades === 0 ? "text-zinc-500" : getPnlTone(metrics.totalRealizedPnl),
        },
        {
            label: "Exit Events",
            value: metrics.totalTrades.toLocaleString("en-US"),
            valueClassName: "text-zinc-900",
        },
        {
            label: "Avg. P&L",
            value: metrics.totalTrades === 0 ? "—" : formatSignedCurrency(metrics.avgTradePnl),
            valueClassName: metrics.totalTrades === 0 ? "text-zinc-500" : getPnlTone(metrics.avgTradePnl),
        },
    ];

    return (
        <div className="flex w-full min-w-0 flex-col gap-3">
            <section className="overflow-hidden rounded-lg border border-zinc-200 bg-white">
                <div className="flex items-center justify-between gap-3 border-b border-zinc-100 px-3 py-2.5">
                    <h3 className="text-[13px] font-medium text-zinc-800">
                        Performance
                    </h3>
                    <span className="text-xs text-zinc-500 tabular-nums">
                        {metrics.totalTrades} exit {metrics.totalTrades === 1 ? "event" : "events"}
                    </span>
                </div>

                <div className="grid grid-cols-2 divide-x divide-y divide-zinc-100 sm:grid-cols-3 xl:grid-cols-5 xl:divide-y-0">
                    {performanceMetrics.map((metric) => (
                        <div key={metric.label} className="min-w-0 px-3 py-2.5">
                            <p className="truncate text-xs font-medium text-zinc-500">
                                {metric.label}
                            </p>
                            <p
                                className={`mt-1 truncate font-mono text-sm font-semibold leading-5 tabular-nums ${metric.valueClassName}`}
                            >
                                {metric.value}
                            </p>
                        </div>
                    ))}
                </div>
            </section>

            <section className="overflow-hidden rounded-lg border border-zinc-200 bg-white">
                <div className="flex items-center justify-between gap-3 border-b border-zinc-100 px-3 py-2.5">
                    <h3 className="text-[13px] font-medium text-zinc-800">
                        Exit events
                    </h3>
                    <span className="text-xs text-zinc-500">
                        {strategy.strategyName}
                    </span>
                </div>

                {closedEvents.length > 0 ? (
                    <div tabIndex={0} aria-label="Strategy exit events table" className="max-h-[300px] overflow-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400">
                        <table className="w-full min-w-[620px] table-fixed border-collapse">
                            <thead className="sticky top-0 z-10 bg-zinc-50">
                                <tr className="border-b border-zinc-200 text-xs font-medium text-zinc-500">
                                    <th className="w-[20%] px-3 py-2 text-left">Date</th>
                                    <th className="w-[20%] px-3 py-2 text-left">Symbol</th>
                                    <th className="w-[12%] px-3 py-2 text-left">Side</th>
                                    <th className="w-[14%] px-3 py-2 text-right">Qty</th>
                                    <th className="w-[18%] px-3 py-2 text-right">Realized P&amp;L</th>
                                    <th className="w-[16%] px-3 py-2 text-right">Close Time</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-100">
                                {closedEvents.map((ev) => {
                                    const isLong = ev.positionType.toLowerCase() === "buy";

                                    return (
                                        <tr
                                            key={ev.id}
                                            className="text-[13px] transition-colors hover:bg-zinc-50"
                                        >
                                            <td className="whitespace-nowrap px-3 py-2 font-mono text-zinc-600 tabular-nums">
                                                {formatCloseDate(ev.date)}
                                            </td>
                                            <td className="truncate px-3 py-2 font-semibold text-zinc-800">
                                                {ev.symbolName}
                                            </td>
                                            <td className={`px-3 py-2 font-medium ${isLong ? "text-emerald-700" : "text-rose-700"}`}>
                                                {isLong ? "Long" : "Short"}
                                            </td>
                                            <td className="truncate px-3 py-2 text-right font-mono text-zinc-600 tabular-nums">
                                                {formatQuantity(ev.quantity)}
                                            </td>
                                            <td
                                                className={`whitespace-nowrap px-3 py-2 text-right font-mono font-semibold tabular-nums ${getPnlTone(ev.result)}`}
                                            >
                                                {formatSignedCurrency(ev.result)}
                                            </td>
                                            <td className="whitespace-nowrap px-3 py-2 text-right font-mono text-xs text-zinc-500">
                                                {formatCloseTime(ev.time)}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className="flex min-h-[112px] flex-col items-center justify-center px-4 text-center">
                        <p className="text-sm font-medium text-zinc-700">
                            No exit events yet
                        </p>
                        <p className="mt-1 text-xs text-zinc-500">
                            Closed positions and partial exits using this strategy will appear here.
                        </p>
                    </div>
                )}
            </section>
        </div>
    );
}
