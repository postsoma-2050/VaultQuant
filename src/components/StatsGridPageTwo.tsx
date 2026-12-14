"use client";

import React, { useMemo } from "react";
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
    Cell,
    ReferenceLine,
} from "recharts";

interface PerformanceRow { symbol: string; gains: number; losses: number; net: number; count: number }
interface StatsGridPageTwoProps {
    start?: string;
    end?: string;
    closedTradeCount?: number;
    scopeLabel?: string;
    oterData: {
        performance: {
            gains: number;
            losses: number;
            net: number;
            instruments: PerformanceRow[];
            exits: { id: string; symbol: string; date: string; pnl: number }[];
            weekdays: { day: string; gains: number; losses: number; net: number; count: number }[];
        };
    };
}

function money(value: number) {
    const rounded = Math.round(Math.abs(value) * 100) / 100;
    return `${rounded === 0 ? "" : value < 0 ? "-" : "+"}$${rounded.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function Money({ value }: { value: number }) {
    return <span className={`font-mono tabular-nums font-medium ${value < 0 ? "text-rose-700" : value > 0 ? "text-emerald-700" : "text-zinc-600"}`}>{money(value)}</span>;
}

function formatAxisCurrency(value: number) {
    const abs = Math.abs(value);
    const sign = value < 0 ? "-" : "";
    if (abs >= 1000) {
        const k = abs / 1000;
        return `${sign}$${Number.isInteger(k) ? k.toFixed(0) : k.toFixed(1)}k`;
    }
    return `${sign}$${abs.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
}

function formatShortDate(dateStr: string) {
    const parts = dateStr.split("-");
    if (parts.length !== 3) return dateStr;
    return `${parts[1]}/${parts[2]}/${parts[0].slice(2)}`;
}

function ExitAxisTick(props: { x?: number; y?: number; payload?: { value?: string } }) {
    const { x = 0, y = 0, payload } = props;
    const raw = payload?.value ?? "";
    const [symbol, date] = raw.split("|");
    return (
        <g transform={`translate(${x},${y})`}>
            <text x={0} y={0} dy={12} textAnchor="middle" fill="#27272a" fontSize={11} fontWeight={600}>
                {symbol || "Unknown"}
            </text>
            {date && (
                <text x={0} y={0} dy={25} textAnchor="middle" fill="#71717a" fontSize={10}>
                    {formatShortDate(date)}
                </text>
            )}
        </g>
    );
}

function InstrumentTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload: PerformanceRow }> }) {
    if (!active || !payload?.length) return null;
    const row = payload[0].payload;
    return (
        <div className="min-w-[190px] rounded-xl border border-zinc-200 bg-white p-3 text-xs shadow-lg">
            <div className="flex items-center justify-between gap-3 border-b border-zinc-100 pb-1.5">
                <span className="font-semibold text-zinc-900">{row.symbol}</span>
                <span className="text-zinc-500">{row.count} {row.count === 1 ? "exit" : "exits"}</span>
            </div>
            <div className="mt-2 flex flex-col gap-1">
                <div className="flex items-center justify-between gap-4">
                    <span className="text-zinc-500">Total gains</span>
                    <Money value={row.gains} />
                </div>
                <div className="flex items-center justify-between gap-4">
                    <span className="text-zinc-500">Total losses</span>
                    <Money value={row.losses} />
                </div>
                <div className="mt-1 flex items-center justify-between gap-4 border-t border-zinc-100 pt-1.5">
                    <span className="font-medium text-zinc-700">Net P&amp;L</span>
                    <Money value={row.net} />
                </div>
            </div>
        </div>
    );
}

function ExitTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload: { symbol: string; date: string; pnl: number } }> }) {
    if (!active || !payload?.length) return null;
    const item = payload[0].payload;
    return (
        <div className="min-w-[180px] rounded-xl border border-zinc-200 bg-white p-3 text-xs shadow-lg">
            <div className="flex items-center justify-between gap-3 border-b border-zinc-100 pb-1.5">
                <span className="font-semibold text-zinc-900">{item.symbol || "Unknown"}</span>
                <span className="font-mono text-zinc-500">{item.date}</span>
            </div>
            <div className="mt-2 flex items-center justify-between gap-4">
                <span className="text-zinc-500">Realized P&amp;L</span>
                <Money value={item.pnl} />
            </div>
        </div>
    );
}

function WeekdayTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload: { day: string; gains: number; losses: number; net: number; count: number } }> }) {
    if (!active || !payload?.length) return null;
    const row = payload[0].payload;
    return (
        <div className="min-w-[190px] rounded-xl border border-zinc-200 bg-white p-3 text-xs shadow-lg">
            <div className="flex items-center justify-between gap-3 border-b border-zinc-100 pb-1.5">
                <span className="font-semibold text-zinc-900">{row.day}</span>
                <span className="text-zinc-500">{row.count} {row.count === 1 ? "exit" : "exits"}</span>
            </div>
            <div className="mt-2 flex flex-col gap-1">
                <div className="flex items-center justify-between gap-4">
                    <span className="text-zinc-500">Total gains</span>
                    <Money value={row.gains} />
                </div>
                <div className="flex items-center justify-between gap-4">
                    <span className="text-zinc-500">Total losses</span>
                    <Money value={row.losses} />
                </div>
                <div className="mt-1 flex items-center justify-between gap-4 border-t border-zinc-100 pt-1.5">
                    <span className="font-medium text-zinc-700">Net P&amp;L</span>
                    <Money value={row.net} />
                </div>
            </div>
        </div>
    );
}

export function StatsGridPageTwo({ scopeLabel = "Current trade filter", oterData }: StatsGridPageTwoProps) {
    const { gains, losses, net, instruments, exits, weekdays } = oterData.performance;
    const count = instruments.reduce((sum, item) => sum + item.count, 0);
    const absLosses = Math.abs(losses);
    const grossVolume = gains + absLosses;
    const gainShare = grossVolume > 0 ? (gains / grossVolume) * 100 : 0;
    const lossShare = grossVolume > 0 ? (absLosses / grossVolume) * 100 : 0;

    const exitChartData = useMemo(
        () =>
            exits.map((item, idx) => ({
                ...item,
                symbol: item.symbol || "Unknown",
                axisLabel: `${item.symbol || "Unknown"}|${item.date}|${idx}`,
            })),
        [exits]
    );

    const instrumentChartData = useMemo(
        () =>
            instruments.map((item) => ({
                ...item,
                rightAxisKey: `${item.symbol}|${item.net}`,
            })),
        [instruments]
    );

    const instrumentChartHeight = Math.max(320, instruments.length * 25);

    return (
        <div className="flex min-w-0 flex-col gap-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500">
                <span>Realized P&amp;L · {scopeLabel}</span>
                <span>·</span>
                <span>{count} exit {count === 1 ? "event" : "events"}</span>
                <span>·</span>
                <span>Includes partial and final exits</span>
            </div>

            <div className="rounded-lg border border-zinc-200 bg-white p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-4">
                    <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
                        <div>
                            <span className="text-xs text-zinc-500">Total gains </span>
                            <span className="text-sm"><Money value={gains} /></span>
                        </div>
                        <div>
                            <span className="text-xs text-zinc-500">Total losses </span>
                            <span className="text-sm"><Money value={losses} /></span>
                        </div>
                    </div>
                    <div>
                        <span className="text-xs text-zinc-500">Net realized P&amp;L </span>
                        <span className="text-base"><Money value={net} /></span>
                    </div>
                </div>
                <div className="mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-zinc-100" aria-label="Gross gains versus gross losses ratio">
                    <div
                        className="h-full bg-emerald-500 transition-[width] duration-300"
                        style={{ width: `${gainShare}%` }}
                    />
                    <div
                        className="h-full bg-rose-500 transition-[width] duration-300"
                        style={{ width: `${lossShare}%` }}
                    />
                </div>
            </div>

            {count === 0 ? (
                <div className="rounded-lg border border-dashed border-zinc-200 bg-white px-4 py-12 text-center text-sm text-zinc-500">No realized exits in this period.</div>
            ) : (
                <>
                    <div className="grid min-w-0 gap-4 xl:grid-cols-12">
                        <section className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-zinc-200 bg-white xl:col-span-5">
                            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-zinc-100 px-4 py-3">
                                <div>
                                    <h2 className="text-sm font-semibold text-zinc-900">Profit and loss by instrument</h2>
                                    <p className="text-xs text-zinc-500">{instruments.length} {instruments.length === 1 ? "instrument" : "instruments"} · net P&amp;L attribution</p>
                                </div>
                                <div className="flex items-center gap-3 text-xs text-zinc-500">
                                    <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-600" aria-hidden="true" />Gains</span>
                                    <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-rose-600" aria-hidden="true" />Losses</span>
                                </div>
                            </div>
                            <div className="max-h-[460px] min-h-[320px] w-full overflow-y-auto px-3 py-3">
                                <div
                                    role="img"
                                    aria-label={`Profit and loss by instrument for ${scopeLabel}. ${instruments.length} ${instruments.length === 1 ? "instrument" : "instruments"}, net realized P&L ${money(net)}.`}
                                    style={{ height: `${instrumentChartHeight}px`, minHeight: "320px" }}
                                    className="w-full min-w-0"
                                >
                                    <ResponsiveContainer width="100%" height="100%">
                                        <BarChart
                                            data={instrumentChartData}
                                            layout="vertical"
                                            stackOffset="sign"
                                            margin={{ top: 4, right: 8, left: 4, bottom: 4 }}
                                        >
                                            <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" horizontal={false} />
                                            <XAxis
                                                type="number"
                                                stroke="#52525b"
                                                fontSize={11}
                                                tickLine={false}
                                                axisLine={false}
                                                tickFormatter={formatAxisCurrency}
                                            />
                                            <YAxis
                                                yAxisId="left"
                                                type="category"
                                                dataKey="symbol"
                                                width={74}
                                                interval={0}
                                                stroke="#3f3f46"
                                                fontSize={11}
                                                fontWeight={600}
                                                tickLine={false}
                                                axisLine={false}
                                            />
                                            <YAxis
                                                yAxisId="right"
                                                orientation="right"
                                                type="category"
                                                dataKey="rightAxisKey"
                                                width={94}
                                                interval={0}
                                                tickLine={false}
                                                axisLine={false}
                                                tick={({ x = 0, y = 0, payload }: { x?: number; y?: number; payload?: { value?: string } }) => {
                                                    const netVal = Number((payload?.value ?? "").split("|")[1] ?? 0);
                                                    const fill = netVal < 0 ? "#be123c" : netVal > 0 ? "#047857" : "#52525b";
                                                    return (
                                                        <text x={x + 88} y={y} dy={4} textAnchor="end" fill={fill} fontSize={11} fontWeight={600} fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace">
                                                            {money(netVal)}
                                                        </text>
                                                    );
                                                }}
                                            />
                                            <ReferenceLine yAxisId="left" x={0} stroke="#a1a1aa" strokeWidth={1} />
                                            <Tooltip content={<InstrumentTooltip />} cursor={{ fill: "#f4f4f5", opacity: 0.6 }} />
                                            <Bar yAxisId="left" dataKey="gains" stackId="inst" fill="#059669" radius={[0, 4, 4, 0]} maxBarSize={14} />
                                            <Bar yAxisId="left" dataKey="losses" stackId="inst" fill="#e11d48" radius={[4, 0, 0, 4]} maxBarSize={14} />
                                            <Bar yAxisId="right" dataKey="gains" stackId="inst-right" fill="transparent" maxBarSize={1} isAnimationActive={false} />
                                        </BarChart>
                                    </ResponsiveContainer>
                                </div>
                            </div>
                        </section>

                        <section className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-zinc-200 bg-white xl:col-span-7">
                            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-zinc-100 px-4 py-3">
                                <div>
                                    <h2 className="text-sm font-semibold text-zinc-900">Largest individual exits</h2>
                                    <p className="text-xs text-zinc-500">Up to 10 exits, ordered by absolute P&amp;L</p>
                                </div>
                                <span className="text-xs text-zinc-500">Realized P&amp;L per exit</span>
                            </div>
                            <div
                                role="img"
                                aria-label={`Largest individual exits for ${scopeLabel}. Showing ${exitChartData.length} ${exitChartData.length === 1 ? "exit" : "exits"} ordered by absolute P&L.`}
                                className="flex-1 min-h-[340px] w-full min-w-0 p-4"
                            >
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart
                                        data={exitChartData}
                                        margin={{ top: 8, right: 12, left: 4, bottom: 20 }}
                                    >
                                        <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" vertical={false} />
                                        <XAxis
                                            dataKey="axisLabel"
                                            interval={0}
                                            tickLine={false}
                                            axisLine={false}
                                            tick={<ExitAxisTick />}
                                        />
                                        <YAxis
                                            stroke="#52525b"
                                            fontSize={11}
                                            tickLine={false}
                                            axisLine={false}
                                            tickFormatter={formatAxisCurrency}
                                        />
                                        <ReferenceLine y={0} stroke="#a1a1aa" strokeWidth={1} />
                                        <Tooltip content={<ExitTooltip />} cursor={{ fill: "#f4f4f5", opacity: 0.6 }} />
                                        <Bar dataKey="pnl" radius={[4, 4, 4, 4]} maxBarSize={38}>
                                            {exitChartData.map((entry, index) => (
                                                <Cell
                                                    key={`${entry.id}-${index}`}
                                                    fill={entry.pnl >= 0 ? "#059669" : "#e11d48"}
                                                />
                                            ))}
                                        </Bar>
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </section>
                    </div>

                    <section className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-zinc-200 bg-white">
                        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-zinc-100 px-4 py-3">
                            <div>
                                <h2 className="text-sm font-semibold text-zinc-900">Profit and loss by weekday</h2>
                                <p className="text-xs text-zinc-500">Based on exit dates · {scopeLabel}</p>
                            </div>
                            <div className="flex items-center gap-4 text-xs text-zinc-500">
                                <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-600" aria-hidden="true" />Gains</span>
                                <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-rose-600" aria-hidden="true" />Losses</span>
                            </div>
                        </div>
                        <div
                            role="img"
                            aria-label={`Profit and loss by weekday for ${scopeLabel}.`}
                            className="h-[240px] min-h-[220px] w-full min-w-0 p-4"
                        >
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart
                                    data={weekdays}
                                    stackOffset="sign"
                                    margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
                                >
                                    <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" vertical={false} />
                                    <XAxis
                                        dataKey="day"
                                        stroke="#52525b"
                                        fontSize={11}
                                        fontWeight={600}
                                        tickLine={false}
                                        axisLine={false}
                                    />
                                    <YAxis
                                        stroke="#52525b"
                                        fontSize={11}
                                        tickLine={false}
                                        axisLine={false}
                                        tickFormatter={formatAxisCurrency}
                                    />
                                    <ReferenceLine y={0} stroke="#a1a1aa" strokeWidth={1} />
                                    <Tooltip content={<WeekdayTooltip />} cursor={{ fill: "#f4f4f5", opacity: 0.6 }} />
                                    <Bar dataKey="gains" stackId="weekday" fill="#059669" radius={[4, 4, 0, 0]} maxBarSize={42} />
                                    <Bar dataKey="losses" stackId="weekday" fill="#e11d48" radius={[0, 0, 4, 4]} maxBarSize={42} />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 divide-x divide-y lg:divide-y-0 divide-zinc-100 border-t border-zinc-100 bg-zinc-50/50 text-xs">
                            {weekdays.map((row) => (
                                <div key={row.day} className="flex min-w-0 flex-col gap-0.5 px-3 py-2.5">
                                    <div className="flex items-center justify-between gap-1">
                                        <span className="font-medium text-zinc-700">{row.day}</span>
                                        <span className="text-xs text-zinc-500">{row.count} {row.count === 1 ? "exit" : "exits"}</span>
                                    </div>
                                    <div className="text-xs">
                                        <Money value={row.net} />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </section>
                </>
            )}
        </div>
    );
}
