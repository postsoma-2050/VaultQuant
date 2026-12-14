"use client";

import { useState } from "react";
import { BookOpen, Pencil, Trash2, ChevronDown, ChevronRight, Star, FileText } from "lucide-react";

import { Trades } from "@/types";
import { CloseEvent } from "@/types/dbSchema.types";
import { FollowedStrategyPie } from "@/components/history/FollowedStrategyPie";
import EditTrade from "@/components/history/EditTrade";
import { useDeleteTrade } from "@/hooks/useDeleteTrade";
import { useAppSelector } from "@/redux/store";
import { parseTradeNotes } from "@/lib/tradeNotes";
import { parseCalendarDate } from "@/features/history/sortTrades";
import dayjs from "dayjs";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import DeleteTradeDialog from "@/components/history/DeleteTradeDialog";
import StrategyRules from "@/components/strategies/StrategyRules";

type ClosedTrade = Trades & {
    closeDate: string;
    closeTime: string;
    result: string;
};

const formatQty = (qty: number | string): string => {
    const num = Number(qty);
    if (isNaN(num)) return "0";
    return Number(num.toPrecision(8)).toString();
};

const formatPrice = (price: number | string): string => {
    const num = Number(price);
    if (isNaN(num)) return "0";
    if (Math.abs(num) >= 1) {
        return num.toLocaleString("en-US", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        });
    }
    return num.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 4,
    });
};

const formatCurrency = (val: number, showSign = false): string => {
    if (!Number.isFinite(val)) return "$0.00";
    const isNegative = val < 0;
    const formatted = Math.abs(val).toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
    if (isNegative) return `-$${formatted}`;
    if (showSign && val > 0) return `+$${formatted}`;
    return `$${formatted}`;
};

const INTERNAL_DETAIL_KEYS = new Set(["initialQty", "initialEntryPrice"]);

const combineDateAndTime = (dateStr?: string, timeStr?: string): dayjs.Dayjs | null => {
    const parsedDate = parseCalendarDate(dateStr);
    if (!parsedDate) return null;
    if (timeStr && /^\d{1,2}:\d{2}/.test(timeStr.trim())) {
        const [h, m] = timeStr.trim().split(":").map(Number);
        if (Number.isFinite(h) && Number.isFinite(m)) {
            parsedDate.setHours(h, m, 0, 0);
        }
    }
    return dayjs(parsedDate);
};

const getHoldDuration = (
    openDateStr?: string,
    closeDateStr?: string,
    openTimeStr?: string,
    closeTimeStr?: string
): string => {
    const open = combineDateAndTime(openDateStr, openTimeStr);
    const close = combineDateAndTime(closeDateStr, closeTimeStr);
    if (!open || !close || !open.isValid() || !close.isValid()) return "";

    const diffMinutes = close.diff(open, "minute");
    if (diffMinutes < 0) return "—";
    const diffDays = close.diff(open, "day");
    if (diffDays === 0) {
        const diffHours = close.diff(open, "hour");
        if (diffHours === 0) return "< 1 hr";
        return `${diffHours} ${diffHours === 1 ? "hr" : "hrs"}`;
    }
    return `${diffDays} ${diffDays === 1 ? "day" : "days"}`;
};

type CloseTradesTableProps = {
    trades: ClosedTrade[];
    total?: number;
};

export const CloseTradesTable = ({
    trades,
}: CloseTradesTableProps) => {
    const [strategyDialogOpen, setStrategyDialogOpen] = useState(false);
    const [selectedTrade, setSelectedTrade] = useState<ClosedTrade | null>(null);
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
    const [tradeToDelete, setTradeToDelete] = useState<ClosedTrade | null>(null);
    const [expandedTradeId, setExpandedTradeId] = useState<string | null>(null);

    const { strategies: localStrategies } = useAppSelector(
        (state) => state.strategies
    );
    const { handleDeleteTradeRecord } = useDeleteTrade();

    const handleCountPercentage = (trade: ClosedTrade) => {
        const appliedCloseRules = trade.appliedCloseRules || [];
        const appliedOpenRules = trade.appliedOpenRules || [];
        const strategy = localStrategies.find((s) => s.id === trade.strategyId);
        const totalCloseRulesOverall = strategy?.closePositionRules.length || 0;
        const totalOpenRulesOverall = strategy?.openPositionRules.length || 0;
        const totalRulesOverall = totalCloseRulesOverall + totalOpenRulesOverall;
        const totalRulesFollowed = appliedCloseRules.length + appliedOpenRules.length;
        if (totalRulesOverall === 0) return 0;
        const raw = (totalRulesFollowed / totalRulesOverall) * 100;
        return Math.min(100, Math.max(0, Math.round(raw)));
    };

    const handleStrategyClick = (trade: ClosedTrade) => {
        setSelectedTrade(trade);
        setStrategyDialogOpen(true);
    };

    const toggleExpanded = (tradeId: string) => {
        setExpandedTradeId((prev) => (prev === tradeId ? null : tradeId));
    };

    if (!trades || trades.length === 0) {
        return (
            <div className="border border-zinc-200 rounded-lg p-8 text-center text-zinc-500 bg-white">
                No closed trades yet
            </div>
        );
    }

    // Header totals calculation
    const { totalTrades, winCount, lossCount, breakevenCount, netPnL, totalCost } = (trades || []).reduce(
        (acc, trade) => {
            acc.totalTrades += 1;
            const resultNum = Number(trade.result) || 0;
            acc.netPnL += resultNum;
            if (resultNum > 0) acc.winCount += 1;
            else if (resultNum < 0) acc.lossCount += 1;
            else acc.breakevenCount += 1;

            const entryPrice = Number(trade.entryPrice) || 0;
            const qty = Number(trade.quantitySold) || Number(trade.quantity) || 0;
            acc.totalCost += entryPrice * qty;

            return acc;
        },
        { totalTrades: 0, winCount: 0, lossCount: 0, breakevenCount: 0, netPnL: 0, totalCost: 0 }
    );

    const winRate = totalTrades > 0 ? (winCount / totalTrades) * 100 : 0;
    const totalROIPercent = totalCost > 0 ? (netPnL / totalCost) * 100 : 0;

    return (
        <div className="flex flex-col gap-4 pt-2 w-full min-w-0 max-w-none">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full">
                <div className="border border-zinc-200 rounded-lg p-4 bg-white">
                    <div className="flex items-center justify-between">
                        <p className="text-[13px] font-medium text-zinc-500">Closed trades</p>
                        <span className="text-xs font-medium font-mono tabular-nums text-zinc-500">
                            {winCount}W - {lossCount}L{breakevenCount > 0 ? ` - ${breakevenCount}BE` : ""}
                        </span>
                    </div>
                    <p className="text-2xl font-semibold text-zinc-900 font-mono tabular-nums mt-1.5">{totalTrades}</p>
                </div>

                <div className="border border-zinc-200 rounded-lg p-4 bg-white">
                    <div className="flex items-center justify-between">
                        <p className="text-[13px] font-medium text-zinc-500">Win rate</p>
                        <span className="text-xs font-medium text-emerald-700 tabular-nums">
                            {winCount} {winCount === 1 ? "winner" : "winners"}
                        </span>
                    </div>
                    <p className="text-2xl font-semibold text-zinc-900 font-mono tabular-nums mt-1.5">
                        {winRate.toFixed(1)}%
                    </p>
                </div>

                <div className="border border-zinc-200 rounded-lg p-4 bg-white">
                    <div className="flex items-center justify-between">
                        <p className="text-[13px] font-medium text-zinc-500">Net realized P&amp;L</p>
                        <span className={`text-xs font-medium font-mono tabular-nums ${
                            totalROIPercent > 0
                                ? "text-emerald-700"
                                : totalROIPercent < 0
                                ? "text-rose-700"
                                : "text-zinc-700"
                        }`}>
                            {totalROIPercent > 0 ? "+" : ""}{totalROIPercent.toFixed(2)}%
                        </span>
                    </div>
                    <p className={`text-2xl font-semibold font-mono tabular-nums mt-1.5 ${
                        netPnL > 0
                            ? "text-emerald-700"
                            : netPnL < 0
                            ? "text-rose-700"
                            : "text-zinc-700"
                    }`}>
                        {formatCurrency(netPnL, true)}
                    </p>
                </div>
            </div>

            <div className="space-y-1.5 w-full min-w-0">
                <div className="border border-zinc-200 rounded-lg bg-white overflow-x-auto w-full min-w-0 max-w-none">
                    <table className="w-full min-w-[880px] border-collapse text-left">
                        <thead>
                            <tr className="bg-zinc-50 border-b border-zinc-200 text-xs font-medium text-zinc-600">
                                <th scope="col" className="sticky left-0 z-20 bg-zinc-50 border-r border-zinc-200/70 px-3 py-2.5 text-left font-medium whitespace-nowrap">
                                    Symbol
                                </th>
                                <th scope="col" className="px-3 py-2.5 text-center font-medium whitespace-nowrap">
                                    Open → Close
                                </th>
                                <th scope="col" className="px-3 py-2.5 text-right font-medium whitespace-nowrap">
                                    Entry → Exit
                                </th>
                                <th scope="col" className="px-3 py-2.5 text-right font-medium whitespace-nowrap">
                                    Qty
                                </th>
                                <th scope="col" className="px-3 py-2.5 text-right font-medium whitespace-nowrap">
                                    Result (%)
                                </th>
                                <th scope="col" className="px-3 py-2.5 text-center font-medium whitespace-nowrap">
                                    Rating
                                </th>
                                <th scope="col" className="px-3 py-2.5 text-right font-medium whitespace-nowrap">
                                    Actions
                                </th>
                            </tr>
                        </thead>

                        {trades.map((trade) => {
                            const closeEvents = trade.closeEvents || [];
                            const isNewSystem = !!(trade.openOtherDetails && typeof trade.openOtherDetails === "object" && "initialQty" in trade.openOtherDetails);
                            const hasPartials = isNewSystem ? closeEvents.length > 1 : closeEvents.length > 0;
                            const isExpanded = expandedTradeId === trade.id;

                            let totalQty = 0;
                            let totalResult = 0;
                            let avgSellPrice = 0;
                            let allCloseEvents: (CloseEvent & { isFinal?: boolean })[] = [];

                            if (isNewSystem) {
                                const sellEvents = closeEvents.filter(e => {
                                    const qChange = e.quantityChange !== undefined ? e.quantityChange : (e.quantitySold !== undefined ? -e.quantitySold : 0);
                                    return qChange < 0;
                                });
                                totalQty = sellEvents.reduce((sum, e) => sum + (e.quantitySold || 0), 0);
                                totalResult = Number(trade.result) || 0;
                                
                                if (totalQty > 0) {
                                    const weightedSellSum = sellEvents.reduce((sum, e) => sum + ((e.price || e.sellPrice || 0) * (e.quantitySold || 0)), 0);
                                    avgSellPrice = weightedSellSum / totalQty;
                                } else {
                                    avgSellPrice = Number(trade.sellPrice) || 0;
                                }

                                allCloseEvents = closeEvents;
                            } else {
                                totalQty = Number(trade.quantitySold) || Number(trade.quantity) || 0;
                                totalResult = Number(trade.result) || 0;
                                avgSellPrice = Number(trade.sellPrice) || 0;
                                const finalResult = trade.result !== undefined ? Number(trade.result) : 0;
                                allCloseEvents = closeEvents.length > 0 ? [
                                    ...closeEvents,
                                    {
                                        id: "final-close",
                                        date: trade.closeDate,
                                        time: trade.closeTime,
                                        quantitySold: totalQty,
                                        sellPrice: Number(trade.sellPrice) || 0,
                                        result: finalResult,
                                        isFinal: true,
                                    }
                                ] : [];
                            }

                            const entryPriceNum = Number(trade.entryPrice) || 0;
                            const exitPriceNum = avgSellPrice || Number(trade.sellPrice) || 0;
                            
                            let tradeROIPercent: number | null = null;
                            if (entryPriceNum > 0) {
                                const isBuy = trade.positionType === "buy";
                                tradeROIPercent = ((exitPriceNum - entryPriceNum) / entryPriceNum) * 100 * (isBuy ? 1 : -1);
                            }

                            const holdDuration = getHoldDuration(trade.openDate, trade.closeDate, trade.openTime, trade.closeTime);
                            const parsedOpen = parseCalendarDate(trade.openDate);
                            const parsedClose = parseCalendarDate(trade.closeDate);
                            const userOpenDetails = Object.entries(trade.openOtherDetails || {}).filter(([k]) => !INTERNAL_DETAIL_KEYS.has(k));
                            const userCloseDetails = Object.entries(trade.closeOtherDetails || {}).filter(([k]) => !INTERNAL_DETAIL_KEYS.has(k));
                            const tradeNotes = trade.notes ? parseTradeNotes(trade.notes, trade.openDate, trade.id) : [];

                            return (
                                <tbody key={trade.id} className="border-b border-zinc-100 last:border-b-0 [content-visibility:auto] [contain-intrinsic-size:auto_58px]">
                                    <tr className="group hover:bg-zinc-50/80 transition-colors">
                                        <td className="sticky left-0 z-10 bg-white group-hover:bg-zinc-50 border-r border-zinc-100 px-3 py-3 align-middle transition-colors">
                                            <div className="flex min-w-0 items-center gap-2">
                                                {hasPartials ? (
                                                    <button
                                                        type="button"
                                                        aria-expanded={isExpanded}
                                                        aria-label={`${isExpanded ? "Collapse" : "Expand"} ${trade.symbolName} execution history`}
                                                        onClick={() => toggleExpanded(trade.id)}
                                                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded text-zinc-500 hover:text-zinc-800 hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
                                                    >
                                                        {isExpanded ? (
                                                            <ChevronDown className="w-4 h-4" aria-hidden="true" />
                                                        ) : (
                                                            <ChevronRight className="w-4 h-4" aria-hidden="true" />
                                                        )}
                                                    </button>
                                                ) : (
                                                    <span className="inline-block h-7 w-7 shrink-0" aria-hidden="true" />
                                                )}
                                                <span
                                                    aria-label={trade.positionType === "buy" ? "Long" : "Short"}
                                                    className={`font-mono text-xs font-semibold shrink-0 ${
                                                        trade.positionType === "buy" ? "text-emerald-700" : "text-rose-700"
                                                    }`}
                                                >
                                                    {trade.positionType === "buy" ? "Long" : "Short"}
                                                </span>
                                                <div className="flex flex-col min-w-0">
                                                    <div className="flex items-center gap-1.5 min-w-0">
                                                        <span className="font-semibold text-[13px] text-zinc-900 uppercase truncate" translate="no">
                                                            {trade.symbolName}
                                                        </span>
                                                        {hasPartials && (
                                                            <span className="text-xs text-zinc-500 shrink-0">
                                                                Partial
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        </td>

                                        <td className="px-3 py-3 align-middle whitespace-nowrap">
                                            <div className="flex flex-col items-center justify-center text-xs">
                                                <div className="flex items-center gap-1 font-mono tabular-nums text-zinc-600">
                                                    <span>
                                                        {parsedOpen
                                                            ? new Intl.DateTimeFormat("en-US", {
                                                                  day: "2-digit",
                                                                  month: "short",
                                                              }).format(parsedOpen)
                                                            : trade.openDate}
                                                    </span>
                                                    <span className="text-zinc-300" aria-hidden="true">→</span>
                                                    <span>
                                                        {parsedClose
                                                            ? new Intl.DateTimeFormat("en-US", {
                                                                  day: "2-digit",
                                                                  month: "short",
                                                              }).format(parsedClose)
                                                            : trade.closeDate}
                                                    </span>
                                                </div>
                                                {holdDuration && (
                                                    <span className="text-xs font-mono text-zinc-500 mt-0.5">
                                                        {holdDuration}
                                                    </span>
                                                )}
                                            </div>
                                        </td>

                                        <td className="px-3 py-3 text-right align-middle text-[13px] font-mono tabular-nums text-zinc-700 whitespace-nowrap">
                                            <div className="inline-flex items-center justify-end gap-1">
                                                <span>${formatPrice(trade.entryPrice || "")}</span>
                                                <span className="text-zinc-300" aria-hidden="true">→</span>
                                                {hasPartials ? (
                                                    <span className="inline-flex items-center gap-1">
                                                        ${formatPrice(avgSellPrice)}
                                                        <span className="text-xs text-zinc-500">avg</span>
                                                    </span>
                                                ) : (
                                                    <span>${formatPrice(trade.sellPrice || "")}</span>
                                                )}
                                            </div>
                                        </td>

                                        <td className="px-3 py-3 text-right align-middle text-[13px] font-mono tabular-nums text-zinc-600 whitespace-nowrap">
                                            {formatQty(totalQty)}
                                        </td>

                                        <td className="px-3 py-3 text-right align-middle text-[13px] font-mono tabular-nums whitespace-nowrap">
                                            <div className="flex flex-col items-end justify-center">
                                                <span className={`font-semibold ${
                                                    totalResult > 0
                                                        ? "text-emerald-700"
                                                        : totalResult < 0
                                                        ? "text-rose-700"
                                                        : "text-zinc-700"
                                                }`}>
                                                    {formatCurrency(totalResult, true)}
                                                </span>
                                                {tradeROIPercent !== null && (
                                                    <span className={`text-xs font-medium mt-0.5 ${
                                                        tradeROIPercent > 0
                                                            ? "text-emerald-700"
                                                            : tradeROIPercent < 0
                                                            ? "text-rose-700"
                                                            : "text-zinc-600"
                                                    }`}>
                                                        {tradeROIPercent > 0 ? "+" : ""}{tradeROIPercent.toFixed(2)}%
                                                    </span>
                                                )}
                                            </div>
                                        </td>

                                        <td className="px-3 py-3 text-center align-middle whitespace-nowrap">
                                            {trade.rating && trade.rating > 0 ? (
                                                <div className="inline-flex items-center justify-center gap-1 text-xs font-mono tabular-nums">
                                                    <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-600" aria-hidden="true" />
                                                    <span className="font-semibold text-zinc-700">{trade.rating}</span>
                                                </div>
                                            ) : (
                                                <span className="text-zinc-500">—</span>
                                            )}
                                        </td>

                                        <td className="px-3 py-3 text-right align-middle whitespace-nowrap">
                                            <div className="inline-flex items-center justify-end gap-0.5">
                                                {/* Strategy */}
                                                {trade.strategyId && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleStrategyClick(trade)}
                                                        className="p-1.5 rounded hover:bg-zinc-100 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
                                                        aria-label={`View strategy rules for ${trade.symbolName} (${handleCountPercentage(trade)}% followed)`}
                                                    >
                                                        <FollowedStrategyPie
                                                            percentage={handleCountPercentage(trade)}
                                                        />
                                                    </button>
                                                )}
                                                {/* Notes Manager */}
                                                <EditTrade
                                                    existingTrade={trade}
                                                    initialTab="notes"
                                                    trigger={
                                                        <button
                                                            type="button"
                                                            aria-label={`Edit notes for ${trade.symbolName}${tradeNotes.length > 0 ? ` (${tradeNotes.length} notes)` : ""}`}
                                                            title={tradeNotes.length > 0 ? `${tradeNotes.length} trade notes` : "Add trade note"}
                                                            className={`p-1.5 rounded transition-colors relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 ${
                                                                tradeNotes.length > 0
                                                                    ? "text-amber-700 bg-amber-50 hover:bg-amber-100 hover:text-amber-800"
                                                                    : "text-zinc-500 hover:text-zinc-700 hover:bg-zinc-100"
                                                            }`}
                                                        >
                                                            <BookOpen className="w-4 h-4" aria-hidden="true" />
                                                            {tradeNotes.length > 0 && (
                                                                <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-amber-600 border border-white" aria-hidden="true" />
                                                            )}
                                                        </button>
                                                    }
                                                />

                                                {/* Custom Fields (Keyboard accessible Popover) */}
                                                {(userOpenDetails.length > 0 || userCloseDetails.length > 0) && (
                                                    <Popover>
                                                        <PopoverTrigger asChild>
                                                            <button
                                                                type="button"
                                                                className="p-1.5 rounded hover:bg-zinc-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
                                                                aria-label={`View custom fields for ${trade.symbolName}`}
                                                            >
                                                                <FileText className="w-4 h-4 text-zinc-500 hover:text-zinc-700" aria-hidden="true" />
                                                            </button>
                                                        </PopoverTrigger>
                                                        <PopoverContent className="w-72" align="end">
                                                            <div className="space-y-3">
                                                                {userOpenDetails.length > 0 && (
                                                                    <div>
                                                                        <h4 className="text-xs font-semibold text-zinc-600 mb-1">Open Details</h4>
                                                                        <div className="space-y-1 font-mono text-xs">
                                                                            {userOpenDetails.map(([key, value]) => (
                                                                                <div key={key} className="flex justify-between gap-2">
                                                                                    <span className="text-zinc-500 font-sans truncate">{key}:</span>
                                                                                    <span className="text-zinc-800 font-medium">{value || "—"}</span>
                                                                                </div>
                                                                            ))}
                                                                        </div>
                                                                    </div>
                                                                )}
                                                                {userCloseDetails.length > 0 && (
                                                                    <div>
                                                                        <h4 className="text-xs font-semibold text-zinc-600 mb-1">Close Details</h4>
                                                                        <div className="space-y-1 font-mono text-xs">
                                                                            {userCloseDetails.map(([key, value]) => (
                                                                                <div key={key} className="flex justify-between gap-2">
                                                                                    <span className="text-zinc-500 font-sans truncate">{key}:</span>
                                                                                    <span className="text-zinc-800 font-medium">{value || "—"}</span>
                                                                                </div>
                                                                            ))}
                                                                        </div>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </PopoverContent>
                                                    </Popover>
                                                )}

                                                {/* Edit */}
                                                <EditTrade
                                                    existingTrade={trade}
                                                    initialTab="close-details"
                                                    trigger={
                                                        <button type="button" className="p-1.5 rounded hover:bg-zinc-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400" aria-label={`Edit ${trade.symbolName} trade`}>
                                                            <Pencil className="w-4 h-4 text-zinc-500 hover:text-zinc-700" aria-hidden="true" />
                                                        </button>
                                                    }
                                                />

                                                {/* Delete */}
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setTradeToDelete(trade);
                                                        setDeleteDialogOpen(true);
                                                    }}
                                                    className="p-1.5 rounded hover:bg-rose-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                                                    aria-label={`Delete ${trade.symbolName} trade`}
                                                >
                                                    <Trash2 className="w-4 h-4 text-zinc-500 hover:text-rose-700" aria-hidden="true" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>

                                    {hasPartials && isExpanded && (
                                        <tr className="bg-zinc-50">
                                            <td colSpan={7} className="border-t border-zinc-100 px-3 py-3">
                                                <h4 className="text-xs font-medium text-zinc-600 mb-2">
                                                    Execution history · {allCloseEvents.length} {allCloseEvents.length === 1 ? 'event' : 'events'}
                                                </h4>
                                                <div className="space-y-1.5">
                                                    {(() => {
                                                        const initialQty = Number(trade.openOtherDetails?.initialQty) || Number(trade.quantity) || 0;
                                                        const initialPrice = Number(trade.openOtherDetails?.initialEntryPrice) || Number(trade.entryPrice) || 0;
                                                        let runningQty = initialQty;
                                                        let runningPrice = initialPrice;

                                                        return allCloseEvents.map((event, index: number) => {
                                                            const qChange = event.quantityChange !== undefined 
                                                                ? event.quantityChange 
                                                                : (event.quantitySold !== undefined ? -event.quantitySold : 0);
                                                            const isScaleIn = qChange > 0;
                                                            const isFinalClose = event.eventType === "close" || ("isFinal" in event && Boolean(event.isFinal));
                                                            const displayPrice = event.price !== undefined ? event.price : (event.sellPrice !== undefined ? event.sellPrice : 0);
                                                            const parsedEvDate = parseCalendarDate(event.date);

                                                            if (isScaleIn) {
                                                                const newQty = runningQty + qChange;
                                                                runningPrice = newQty > 0 ? (runningPrice * runningQty + displayPrice * qChange) / newQty : runningPrice;
                                                                runningQty = newQty;
                                                            } else {
                                                                runningQty = runningQty + qChange;
                                                            }

                                                            return (
                                                                <div 
                                                                    key={event.id || index}
                                                                    className="grid grid-cols-12 gap-2 py-2 text-xs font-mono tabular-nums bg-white rounded-md px-3 border border-zinc-200 items-center"
                                                                >
                                                                    <div className="col-span-3 flex items-center gap-1.5 text-zinc-600 font-sans">
                                                                        {parsedEvDate
                                                                            ? new Intl.DateTimeFormat("en-US", {
                                                                                  day: "2-digit",
                                                                                  month: "short",
                                                                              }).format(parsedEvDate)
                                                                            : event.date}
                                                                        <span className="text-xs text-zinc-500 font-mono">{event.time}</span>
                                                                        {isFinalClose && (
                                                                            <span className="text-xs text-zinc-700 font-medium">
                                                                                Final
                                                                            </span>
                                                                        )}
                                                                    </div>

                                                                    <div className="col-span-3 text-zinc-700">
                                                                        <span className="text-zinc-400">@ </span>
                                                                        ${formatPrice(displayPrice)}
                                                                    </div>

                                                                    <div className="col-span-3 font-sans">
                                                                        {isScaleIn ? (
                                                                            <span className="text-xs font-medium text-emerald-700">
                                                                                +{formatQty(qChange)} (Add)
                                                                            </span>
                                                                        ) : isFinalClose ? (
                                                                            <span className="text-xs font-medium text-rose-700">
                                                                                {formatQty(qChange)} (Close)
                                                                            </span>
                                                                        ) : (
                                                                            <span className="text-xs font-medium text-amber-700">
                                                                                {formatQty(qChange)} (Reduce)
                                                                            </span>
                                                                        )}
                                                                    </div>

                                                                    <div className="col-span-3 flex items-center gap-1 justify-end font-semibold">
                                                                        {isScaleIn ? (
                                                                            <span className="text-xs text-zinc-500 font-medium">
                                                                                Avg: ${formatPrice(runningPrice)}
                                                                            </span>
                                                                        ) : event.result !== undefined && event.result !== 0 ? (
                                                                            <span className={event.result > 0 ? "text-emerald-700" : "text-rose-700"}>
                                                                                {formatCurrency(event.result, true)}
                                                                            </span>
                                                                        ) : (
                                                                            <span className="text-zinc-400">—</span>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            );
                                                        });
                                                    })()}
                                                </div>
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            );
                        })}
                    </table>
                </div>
                <p className="text-xs text-zinc-500 px-1 min-[1120px]:hidden">
                    Scroll horizontally inside the table to view all dates, prices, and actions.
                </p>
            </div>

            {/* Strategy Rules Dialog */}
            <Dialog open={strategyDialogOpen} onOpenChange={setStrategyDialogOpen}>
                <DialogContent className="max-w-xl">
                    <DialogHeader>
                        <DialogTitle>
                            Applied Strategy Rules ·{" "}
                            {selectedTrade &&
                                (localStrategies.find(
                                    (s) => s.id === selectedTrade.strategyId
                                )?.strategyName || "Historical Rules")}
                        </DialogTitle>
                    </DialogHeader>
                    {selectedTrade && selectedTrade.strategyId && (() => {
                        const strategy = localStrategies.find(
                            (s) => s.id === selectedTrade.strategyId
                        );
                        if (!strategy) {
                            const appliedOpen = selectedTrade.appliedOpenRules || [];
                            const appliedClose = selectedTrade.appliedCloseRules || [];
                            if (appliedOpen.length === 0 && appliedClose.length === 0) {
                                return (
                                    <div className="py-6 text-center text-sm text-zinc-500">
                                        The strategy linked to this trade is no longer available.
                                    </div>
                                );
                            }
                            const fallbackStrategy = {
                                id: selectedTrade.strategyId,
                                strategyName: "Deleted Strategy",
                                description: null,
                                openPositionRules: appliedOpen,
                                closePositionRules: appliedClose,
                            };
                            return (
                                <div className="space-y-3">
                                    <p className="text-xs text-amber-700 bg-amber-50 p-2 rounded border border-amber-200">
                                        The original strategy definition is no longer available. Showing rules recorded at execution:
                                    </p>
                                    <StrategyRules
                                        strategy={fallbackStrategy}
                                        checkedOpenRules={appliedOpen.map((rule) => rule.id)}
                                        checkedCloseRules={appliedClose.map((rule) => rule.id)}
                                    />
                                </div>
                            );
                        }
                        return (
                            <StrategyRules
                                strategy={strategy}
                                checkedOpenRules={
                                    selectedTrade.appliedOpenRules?.map((rule) => rule.id) || []
                                }
                                checkedCloseRules={
                                    selectedTrade.appliedCloseRules?.map((rule) => rule.id) || []
                                }
                            />
                        );
                    })()}
                </DialogContent>
            </Dialog>

            {/* Delete Trade Confirmation Dialog */}
            <DeleteTradeDialog
                isOpen={deleteDialogOpen}
                onOpenChange={(open) => {
                    setDeleteDialogOpen(open);
                    if (!open) setTradeToDelete(null);
                }}
                symbolName={tradeToDelete?.symbolName}
                message={`Are you sure you want to delete "${tradeToDelete?.symbolName || ""}" (${formatQty(tradeToDelete?.quantitySold || tradeToDelete?.quantity || 0)} shares)?`}
                onConfirm={async () => {
                    if (!tradeToDelete) return false;
                    return handleDeleteTradeRecord(
                        tradeToDelete.id,
                        tradeToDelete.result || "0",
                        tradeToDelete.closeDate || ""
                    );
                }}
            />
        </div>
    );
};

export default CloseTradesTable;
