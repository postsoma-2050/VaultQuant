"use client";

import React, { useMemo } from "react";
import {
    ComposedChart,
    Area,
    Line,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
} from "recharts";
import { Clock, Zap, Target } from "lucide-react";

interface GetOtherDataForGridPageOneResult {
    chartOne: {
        succesfullPositions: number;
        allPositions: number;
    };
    chartTwo: {
        succesfullBuyPositions: number;
        allBuyPositions: number;
    };
    chartThree: {
        succesfullSellPositions: number;
        allSellPositions: number;
    };
    chartFour: {
        allBuyPositions: number;
        averageBuyPositionsPerMonth: number;
    };
    chartFive: {
        allSellPositions: number;
        averageSellPositionsPerMonth: number;
    };
    chartSix: {
        averageTimeInBuyPosition: number;
        averageTimeInSellPosition: number;
    };
    chartSeven: {
        sequenceProfitable: number;
        sequenceLost: number;
    };
}

function formatSignedCurrency(value: number) {
    return `${value >= 0 ? "+" : "-"}$${Math.abs(value).toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

function formatAxisCurrency(value: number) {
    const formatted = Math.abs(value).toLocaleString("en-US");
    return `${value < 0 ? "-" : ""}$${formatted}`;
}

export function StatsGridPageOne({
    tradingData,
    otherData,
    scopeLabel = "All time",
}: {
    tradingData: { date: Date; capital: number; pnl?: number; symbolName?: string; sp500?: number }[];
    otherData: GetOtherDataForGridPageOneResult;
    scopeLabel?: string;
}) {
    // Enrich the already-scoped time-series data with drawdown metrics and monotonic timestamps.
    const { chartPoints, maxDrawdownPct } = useMemo(() => {
        if (!tradingData || tradingData.length === 0) {
            return { chartPoints: [], maxDrawdownPct: 0 };
        }

        // Include the capital immediately before the first realized event.
        let peak = tradingData[0].capital - (tradingData[0].pnl ?? 0);
        let maxDD = 0;
        let maxDDPct = 0;
        let lastTs = -Infinity;

        const points = tradingData.map((d) => {
            const currentCap = d.capital;
            if (currentCap > peak) {
                peak = currentCap;
            }

            const ddVal = currentCap - peak; // always <= 0
            const ddPct = peak > 0 ? (ddVal / peak) * 100 : 0;

            if (ddVal < maxDD) {
                maxDD = ddVal;
                maxDDPct = ddPct;
            }

            const rawTs = d.date.getTime();
            const timestamp = rawTs > lastTs ? rawTs : lastTs + 1;
            lastTs = timestamp;

            return {
                ...d,
                timestamp,
                peak,
                drawdown: ddVal,
                drawdownBand: [currentCap, peak] as [number, number],
                drawdownPctVal: ddPct,
                drawdownPct: ddPct.toFixed(1) + "%",
                formattedDate: d.date.toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "2-digit",
                }),
            };
        });

        return {
            chartPoints: points,
            maxDrawdownPct: maxDDPct,
        };
    }, [tradingData]);

    const periodPnl = useMemo(
        () => chartPoints.reduce((sum, point) => sum + (point.pnl ?? 0), 0),
        [chartPoints]
    );

    // Format hold times
    const formatDuration = (hours: number, totalEvents: number) => {
        if (!totalEvents || totalEvents <= 0 || !hours || hours <= 0) return "—";
        if (hours >= 24) {
            return (hours / 24).toFixed(1) + "d";
        }
        return hours + "h";
    };

    // Render horizontal progress bar for win rate
    const renderProgressBar = (title: string, winRate: number, total: number) => {
        const isEmpty = total <= 0;
        return (
            <div className="flex flex-col gap-2">
                <div className="flex flex-wrap justify-between items-baseline gap-x-2 gap-y-0.5 text-xs font-semibold">
                    <span className="text-zinc-600 font-semibold whitespace-nowrap">{title}</span>
                    <span className="text-zinc-900 font-bold font-mono tabular-nums whitespace-nowrap">
                        {isEmpty ? "—" : `${winRate}%`}{" "}
                        <span className="text-xs text-zinc-500 font-normal font-sans">
                            ({total} {total === 1 ? "exit event" : "exit events"})
                        </span>
                    </span>
                </div>
                {isEmpty ? (
                    <div className="w-full h-2 rounded-full bg-zinc-200" />
                ) : (
                    <div className="w-full flex h-2 rounded-full overflow-hidden bg-rose-500/10">
                        <div className="bg-emerald-600 h-full transition-[width] duration-500" style={{ width: `${winRate}%` }} />
                        <div className="bg-rose-600 h-full transition-[width] duration-500" style={{ width: `${100 - winRate}%` }} />
                    </div>
                )}
            </div>
        );
    };

    interface TooltipPayloadData {
        formattedDate: string;
        capital: number;
        pnl?: number;
        pnlPercent?: number;
        sp500?: number;
        sp500Capital?: number;
        symbolName?: string;
        drawdown: number;
        drawdownPct: string;
    }

    // Custom recharts tooltip
    const CustomTooltip = ({
        active,
        payload,
    }: {
        active?: boolean;
        payload?: Array<{
            payload: TooltipPayloadData;
        }>;
    }) => {
        if (active && payload && payload.length) {
            const data = payload[0].payload;
            const pnl = data.pnl ?? 0;
            const isPnlPositive = pnl >= 0;

            return (
                <div className="bg-white border border-zinc-200 p-4 rounded-lg shadow-lg text-xs flex flex-col gap-2 font-sans min-w-[180px]">
                    <p className="font-semibold text-zinc-500">{data.formattedDate}</p>
                    <div className="flex items-center justify-between">
                        <span className="text-zinc-600 font-medium">Your Equity:</span>
                        <span className="font-bold font-mono tabular-nums text-zinc-900">${Math.round(data.capital).toLocaleString()}</span>
                    </div>
                    {data.sp500 !== undefined && (
                        <div className="flex items-center justify-between">
                            <span className="text-zinc-500 font-medium">10% Benchmark:</span>
                            <span className="font-semibold font-mono tabular-nums text-zinc-600">${Math.round(data.sp500).toLocaleString()}</span>
                        </div>
                    )}
                    <div className="flex items-center justify-between border-t border-zinc-100 pt-2">
                        <span className="text-zinc-600 font-medium">Exit event P&L ({data.symbolName}):</span>
                        <span className={`font-bold font-mono tabular-nums ${isPnlPositive ? "text-emerald-700" : "text-rose-700"}`}>
                            {formatSignedCurrency(pnl)}
                        </span>
                    </div>
                    <div className="flex items-center justify-between">
                        <span className="text-zinc-600 font-medium">Drawdown:</span>
                        <span className="font-bold font-mono tabular-nums text-rose-700">
                            {formatSignedCurrency(data.drawdown)} ({data.drawdownPct})
                        </span>
                    </div>
                </div>
            );
        }
        return null;
    };

    return (
        <div className="flex min-w-0 flex-col gap-6 w-full mt-4">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5 text-xs text-zinc-600">
                <span>
                    Scope <span className="font-medium text-zinc-900">{scopeLabel}</span>
                </span>
                <span>
                    Realized P&amp;L{" "}
                    <span className={`font-mono font-semibold tabular-nums ${periodPnl > 0 ? "text-emerald-700" : periodPnl < 0 ? "text-rose-700" : "text-zinc-700"}`}>
                        {formatSignedCurrency(periodPnl)}
                    </span>
                </span>
                <span>
                    Exit events <span className="font-mono font-semibold text-zinc-900 tabular-nums">{otherData.chartOne.allPositions}</span>
                </span>
                <span>
                    Win rate <span className="font-mono font-semibold text-zinc-900 tabular-nums">{otherData.chartOne.allPositions > 0 ? `${otherData.chartOne.succesfullPositions}%` : "—"}</span>
                </span>
            </div>

            {/* Top row: Equity chart + Win rate */}
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
                {/* Equity Curve Panel */}
                <div className="lg:col-span-3 min-w-0 bg-white rounded-lg border border-zinc-200 p-6 flex flex-col gap-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                            <div>
                                <h2 className="text-sm font-semibold text-zinc-900">Equity Curve vs 10% Annual Benchmark</h2>
                                <p className="text-xs text-zinc-500">10% annualized reference line · {scopeLabel}</p>
                            </div>
                            {maxDrawdownPct < 0 && (
                                <span className="bg-rose-50 text-rose-700 border border-rose-200 px-2 py-0.5 rounded text-xs font-mono font-semibold tabular-nums">
                                    Max DD: {maxDrawdownPct.toFixed(1)}%
                                </span>
                            )}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-600">
                            <span className="inline-flex items-center gap-1.5">
                                <span className="h-0.5 w-3.5 bg-zinc-900 inline-block" aria-hidden="true" />
                                Equity
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <span className="h-0 w-3.5 border-t border-dashed border-zinc-500 inline-block" aria-hidden="true" />
                                10% benchmark
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <span className="h-2.5 w-2.5 rounded-xs bg-rose-700/20 border border-rose-700/40 inline-block" aria-hidden="true" />
                                Drawdown
                            </span>
                        </div>
                    </div>

                    {/* Chart Frame */}
                    <div
                        role="img"
                        aria-label={
                            chartPoints.length === 0
                                ? `Equity curve chart for ${scopeLabel}. No exit events recorded.`
                                : `Equity curve for ${scopeLabel}. ${chartPoints.length} points, realized P&L ${formatSignedCurrency(periodPnl)}, ending equity $${chartPoints[chartPoints.length - 1].capital.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}, max drawdown ${maxDrawdownPct.toFixed(1)}%.`
                        }
                        className="h-[clamp(260px,32vh,340px)] min-h-[260px] w-full min-w-0 mt-2"
                    >
                        {chartPoints.length === 0 ? (
                            <div className="h-full w-full flex items-center justify-center border border-dashed border-zinc-200 rounded-lg text-zinc-500 text-xs">
                                No exit events recorded in this timeframe
                            </div>
                        ) : (
                            <ResponsiveContainer width="100%" height="100%">
                                <ComposedChart data={chartPoints} margin={{ top: 5, right: 8, left: 6, bottom: 0 }}>
                                    <defs>
                                        <linearGradient id="colorEquity" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#18181B" stopOpacity={0.12}/>
                                            <stop offset="95%" stopColor="#18181B" stopOpacity={0.0}/>
                                        </linearGradient>
                                        <linearGradient id="colorDrawdown" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#BE123C" stopOpacity={0.14}/>
                                            <stop offset="95%" stopColor="#BE123C" stopOpacity={0.02}/>
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#E4E4E7" />
                                    <XAxis
                                        type="number"
                                        scale="time"
                                        dataKey="timestamp"
                                        domain={["dataMin", "dataMax"]}
                                        minTickGap={52}
                                        tickFormatter={(ms) =>
                                            new Date(ms).toLocaleDateString("en-US", {
                                                month: "short",
                                                day: "numeric",
                                                year: "2-digit",
                                            })
                                        }
                                        stroke="#52525B"
                                        fontSize={12}
                                        tickLine={false}
                                        axisLine={false}
                                    />
                                    <YAxis
                                        stroke="#52525B"
                                        fontSize={12}
                                        width={68}
                                        tickLine={false}
                                        axisLine={false}
                                        domain={['auto', 'auto']}
                                        tickFormatter={formatAxisCurrency}
                                    />
                                    <Tooltip content={<CustomTooltip />} />
                                    {/* Peak-to-equity Drawdown shading */}
                                    <Area
                                        type="monotone"
                                        dataKey="drawdownBand"
                                        fill="url(#colorDrawdown)"
                                        stroke="none"
                                    />
                                    {/* Benchmark Line */}
                                    <Line
                                        type="monotone"
                                        dataKey="sp500"
                                        stroke="#71717A"
                                        strokeWidth={1.5}
                                        dot={false}
                                        strokeDasharray="4 4"
                                    />
                                    {/* Main Equity Curve */}
                                    <Area
                                        type="monotone"
                                        dataKey="capital"
                                        fill="url(#colorEquity)"
                                        stroke="#18181B"
                                        strokeWidth={2}
                                        dot={false}
                                    />
                                </ComposedChart>
                            </ResponsiveContainer>
                        )}
                    </div>
                </div>

                {/* Win Rate / Profitability Panel */}
                <div className="min-w-0 bg-white rounded-lg border border-zinc-200 p-6 flex flex-col justify-between">
                    <div>
                        <h2 className="text-sm font-semibold text-zinc-900">Win Rate / Performance</h2>
                        <p className="text-xs text-zinc-500">Exit event profitability · {scopeLabel}</p>
                    </div>

                    <div className="flex flex-col gap-6 my-4">
                        {renderProgressBar(
                            "All exit events",
                            otherData.chartOne.succesfullPositions,
                            otherData.chartOne.allPositions
                        )}
                        {renderProgressBar(
                            "Long exit events",
                            otherData.chartTwo.succesfullBuyPositions,
                            otherData.chartTwo.allBuyPositions
                        )}
                        {renderProgressBar(
                            "Short exit events",
                            otherData.chartThree.succesfullSellPositions,
                            otherData.chartThree.allSellPositions
                        )}
                    </div>

                    <div className="bg-zinc-50 border border-zinc-200 rounded-lg p-3 text-xs text-zinc-600">
                        Partial and final exits count as separate exit events. Zero-P&amp;L exit events are included in the loss cohort.
                    </div>
                </div>
            </div>

            {/* Bottom Row: Redesigned Stat Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 w-full">
                {/* 1. Long exit events */}
                <div className="bg-white rounded-lg border border-zinc-200 p-5 flex flex-col justify-between gap-2">
                    <div className="flex justify-between items-start">
                        <span className="text-xs text-zinc-600 font-semibold">Long exit events</span>
                        <Target size={14} className="text-zinc-500" aria-hidden="true" />
                    </div>
                    <div>
                        <span className="text-2xl font-bold font-mono tabular-nums text-zinc-900 tracking-tight">
                            {otherData.chartFour.allBuyPositions}
                        </span>
                        <p className="text-xs text-zinc-500 mt-1">
                            Avg/Month: <span className="font-bold font-mono tabular-nums text-zinc-800">{otherData.chartFour.averageBuyPositionsPerMonth}</span>
                        </p>
                    </div>
                </div>

                {/* 2. Short exit events */}
                <div className="bg-white rounded-lg border border-zinc-200 p-5 flex flex-col justify-between gap-2">
                    <div className="flex justify-between items-start">
                        <span className="text-xs text-zinc-600 font-semibold">Short exit events</span>
                        <Target size={14} className="text-zinc-500" aria-hidden="true" />
                    </div>
                    <div>
                        <span className="text-2xl font-bold font-mono tabular-nums text-zinc-900 tracking-tight">
                            {otherData.chartFive.allSellPositions}
                        </span>
                        <p className="text-xs text-zinc-500 mt-1">
                            Avg/Month: <span className="font-bold font-mono tabular-nums text-zinc-800">{otherData.chartFive.averageSellPositionsPerMonth}</span>
                        </p>
                    </div>
                </div>

                {/* 3. Average time in position */}
                <div className="bg-white rounded-lg border border-zinc-200 p-5 flex flex-col justify-between gap-2">
                    <div className="flex justify-between items-start">
                        <span className="text-xs text-zinc-600 font-semibold">Average hold duration per exit event</span>
                        <Clock size={14} className="text-zinc-500" aria-hidden="true" />
                    </div>
                    <div className="flex flex-col gap-1">
                        <div className="flex justify-between text-xs">
                            <span className="text-zinc-500 font-medium">Buys:</span>
                            <span className="font-bold font-mono tabular-nums text-zinc-800">{formatDuration(otherData.chartSix.averageTimeInBuyPosition, otherData.chartFour.allBuyPositions)}</span>
                        </div>
                        <div className="flex justify-between text-xs">
                            <span className="text-zinc-500 font-medium">Sells:</span>
                            <span className="font-bold font-mono tabular-nums text-zinc-800">{formatDuration(otherData.chartSix.averageTimeInSellPosition, otherData.chartFive.allSellPositions)}</span>
                        </div>
                    </div>
                </div>

                {/* 4. Streaks */}
                <div className="bg-white rounded-lg border border-zinc-200 p-5 flex flex-col justify-between gap-2">
                    <div className="flex justify-between items-start">
                        <span className="text-xs text-zinc-600 font-semibold">Consecutive exit events</span>
                        <Zap size={14} className="text-zinc-500" aria-hidden="true" />
                    </div>
                    <div className="flex items-center gap-3">
                        <div className="flex-1 bg-emerald-50 border border-emerald-200 rounded-lg p-2 text-center">
                            <p className="text-xs font-semibold text-emerald-700">Wins</p>
                            <span className="text-sm font-bold font-mono tabular-nums text-emerald-800">
                                <span aria-hidden="true">▲ </span>{otherData.chartSeven.sequenceProfitable}
                            </span>
                        </div>
                        <div className="flex-1 bg-rose-50 border border-rose-200 rounded-lg p-2 text-center">
                            <p className="text-xs font-semibold text-rose-700">Losses</p>
                            <span className="text-sm font-bold font-mono tabular-nums text-rose-800">
                                <span aria-hidden="true">▼ </span>{otherData.chartSeven.sequenceLost}
                            </span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
