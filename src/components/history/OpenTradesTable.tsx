"use client";

import { useState, useEffect, useMemo } from "react";
import { BookOpen, Trash2, ChevronDown, ChevronRight, RefreshCw, XCircle, PlusCircle, MinusCircle, Pencil, Layers, Calendar } from "lucide-react";

import { Trades } from "@/types";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover";
import { TradeDialog } from "../trade-dialog";
import DeleteTradeDialog from "./DeleteTradeDialog";
import { useDeleteOpenTrade } from "@/hooks/useDeleteOpenTrade";
import { Sheet, SheetContent } from "../ui/sheet";
import { parseTradeNotes } from "@/lib/tradeNotes";
import dayjs from "dayjs";
import { useMarketPrices } from "@/hooks/useMarketPrices";
import { deletePositionEvent } from "@/server/actions/trades";
import { useAppDispatch } from "@/redux/store";
import { updateTradeInList } from "@/redux/slices/tradeRecordsSlice";
import { updateTradeInFilteredList } from "@/redux/slices/historyPageSlice";
import { toast } from "sonner";
import {
    aggregateOpenPositions,
    calculatePositionPnL,
    PositionEventTimelineItem,
} from "@/features/positions/aggregatePositions";
import { parseCalendarDate } from "@/features/history/sortTrades";

type OpenTradesTableProps = {
    trades: Trades[];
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
            maximumFractionDigits: 4,
        });
    }
    return num.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 6,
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

export const OpenTradesTable = ({ trades }: OpenTradesTableProps) => {
    const dispatch = useAppDispatch();
    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
    const [tradeToDelete, setTradeToDelete] = useState<Trades | null>(null);
    const [eventToDelete, setEventToDelete] = useState<{ event: PositionEventTimelineItem; symbolName: string } | null>(null);
    const [expandedPositionKey, setExpandedPositionKey] = useState<string | null>(null);
    const [openManageMenuKey, setOpenManageMenuKey] = useState<string | null>(null);
    const [selectedLots, setSelectedLots] = useState<Record<string, string>>({});
    const [adjustSheetState, setAdjustSheetState] = useState<{ trade: Trades; mode: "add" | "reduce" | "close" } | null>(null);
    const [editInitialTrade, setEditInitialTrade] = useState<Trades | null>(null);
    const [tradeNotesTrade, setTradeNotesTrade] = useState<Trades | null>(null);
    const { handleDeleteOpenTrade } = useDeleteOpenTrade();

    const aggregatedPositions = useMemo(() => {
        return aggregateOpenPositions(trades || []);
    }, [trades]);

    const symbols = useMemo(() => {
        return [...new Set(aggregatedPositions.map((p) => p.symbolName))];
    }, [aggregatedPositions]);

    const { prices, loading, lastUpdated, error, refetch } = useMarketPrices(symbols);
    const [relativeTime, setRelativeTime] = useState("Just now");

    useEffect(() => {
        if (!lastUpdated) return;

        const updateText = () => {
            const diffSeconds = Math.floor((Date.now() - lastUpdated.getTime()) / 1000);
            if (diffSeconds < 30) {
                setRelativeTime("Just now");
            } else if (diffSeconds < 60) {
                setRelativeTime(`${diffSeconds}s ago`);
            } else {
                const diffMinutes = Math.floor(diffSeconds / 60);
                setRelativeTime(`${diffMinutes} min ago`);
            }
        };

        updateText();
        const interval = setInterval(updateText, 10000);
        return () => clearInterval(interval);
    }, [lastUpdated]);

    const toggleExpanded = (key: string) => {
        setExpandedPositionKey(expandedPositionKey === key ? null : key);
    };

    if (!aggregatedPositions || aggregatedPositions.length === 0) {
        return (
            <div className="border border-zinc-200 rounded-lg p-8 text-center text-zinc-500 bg-white">
                No open trades yet
            </div>
        );
    }

    let totalPositionCost = 0;
    let totalPositionValue = 0;
    let totalUnrealizedPnL = 0;
    let pricedPositionsCount = 0;
    let unpricedPositionsCount = 0;

    for (const pos of aggregatedPositions) {
        const markPrice = prices[pos.symbolName] ?? null;
        const { pnl, marketValue } = calculatePositionPnL(pos, markPrice);
        totalPositionCost += pos.totalCost;
        totalPositionValue += marketValue;
        if (pnl !== null) {
            totalUnrealizedPnL += pnl;
            pricedPositionsCount += 1;
        } else {
            unpricedPositionsCount += 1;
        }
    }

    const totalROIPercent = totalPositionCost > 0 ? (totalUnrealizedPnL / totalPositionCost) * 100 : 0;
    const quoteStatus = loading && !lastUpdated
        ? { dot: "bg-zinc-400", label: "Loading quotes" }
        : error && !lastUpdated
        ? { dot: "bg-amber-500", label: "Quotes unavailable" }
        : error
        ? { dot: "bg-amber-500", label: "Partial quotes" }
        : lastUpdated
        ? { dot: "bg-emerald-600", label: "Prices current" }
        : { dot: "bg-zinc-400", label: "Quotes unavailable" };

    return (
        <div className="flex flex-col gap-4 pt-2 w-full min-w-0">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="border border-zinc-200 rounded-lg p-4 bg-white">
                    <div className="flex items-center justify-between">
                        <p className="text-[13px] font-medium text-zinc-500">Open positions</p>
                        <span className="inline-flex items-center gap-1.5 text-xs text-zinc-600">
                            <span className={`w-1.5 h-1.5 rounded-full ${quoteStatus.dot}`} aria-hidden="true" />
                            {quoteStatus.label}
                        </span>
                    </div>
                    <div className="flex items-baseline gap-2 mt-2">
                        <p className="text-2xl font-semibold text-zinc-900 font-mono tabular-nums">
                            {aggregatedPositions.length}
                        </p>
                        <button
                            type="button"
                            onClick={refetch}
                            disabled={loading}
                            aria-label="Refresh live market quotes"
                            className="inline-flex min-h-6 items-center gap-1 rounded px-1.5 py-0.5 text-xs text-zinc-600 transition-colors hover:text-zinc-900 disabled:opacity-60"
                        >
                            <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin text-zinc-700" : ""}`} aria-hidden="true" />
                            <span>
                                {loading
                                    ? "Refreshing..."
                                    : lastUpdated
                                    ? `Updated ${relativeTime}`
                                    : error
                                    ? "Retry quotes"
                                    : "Connecting..."}
                            </span>
                        </button>
                    </div>
                </div>

                <div className="border border-zinc-200 rounded-lg p-4 bg-white">
                    <div className="flex items-center justify-between">
                        <p className="text-[13px] font-medium text-zinc-500">Position value</p>
                        <span className="text-xs font-medium font-mono tabular-nums text-zinc-500">
                            Cost {formatCurrency(totalPositionCost)}
                        </span>
                    </div>
                    {pricedPositionsCount === 0 ? (
                        <p className="text-2xl font-semibold text-zinc-500 mt-1.5">
                            {loading ? "Loading..." : "Unavailable"}
                        </p>
                    ) : (
                        <>
                            <p className="text-2xl font-semibold text-zinc-900 font-mono tabular-nums mt-1.5">
                                {formatCurrency(totalPositionValue)}
                            </p>
                            {unpricedPositionsCount > 0 && (
                                <p className="text-xs text-amber-700 mt-0.5">
                                    {unpricedPositionsCount} unpriced {unpricedPositionsCount === 1 ? "position" : "positions"} shown at cost
                                </p>
                            )}
                        </>
                    )}
                </div>

                <div className="border border-zinc-200 rounded-lg p-4 bg-white">
                    <div className="flex items-center justify-between">
                        <p className="text-[13px] font-medium text-zinc-500">Unrealized P&amp;L</p>
                        {pricedPositionsCount > 0 && totalPositionCost > 0 && (
                            <span className={`text-xs font-medium font-mono tabular-nums ${
                                totalUnrealizedPnL > 0
                                    ? "text-emerald-700"
                                    : totalUnrealizedPnL < 0
                                    ? "text-rose-700"
                                    : "text-zinc-700"
                            }`}>
                                {totalUnrealizedPnL > 0 ? "+" : ""}{totalROIPercent.toFixed(2)}%
                            </span>
                        )}
                    </div>
                    {pricedPositionsCount === 0 ? (
                        <p className="text-2xl font-semibold text-zinc-500 mt-1.5">
                            {loading ? "Loading..." : "Unavailable"}
                        </p>
                    ) : (
                        <p className={`text-2xl font-semibold font-mono tabular-nums mt-1.5 ${
                            totalUnrealizedPnL > 0
                                ? "text-emerald-700"
                                : totalUnrealizedPnL < 0
                                ? "text-rose-700"
                                : "text-zinc-700"
                        }`}>
                            {formatCurrency(totalUnrealizedPnL, true)}
                        </p>
                    )}
                </div>
            </div>

            <div className="space-y-1.5 w-full min-w-0">
                <div className="border border-zinc-200 rounded-lg bg-white overflow-x-auto w-full min-w-0 max-w-none">
                    <div className="min-w-[960px] w-full">
                        <div className="grid grid-cols-20 gap-2 px-3 py-2.5 bg-zinc-50 border-b border-zinc-200 text-xs font-medium text-zinc-600 w-full">
                            <div className="col-span-4">Position / Symbol</div>
                            <div className="col-span-3 text-center">Avg Entry (VWAP)</div>
                            <div className="col-span-2 text-center">Mark Price</div>
                            <div className="col-span-2 text-right pr-3">Total Qty</div>
                            <div className="col-span-3 text-right pr-3">Unreal. P&amp;L (%)</div>
                            <div className="col-span-6 text-right">Actions</div>
                        </div>

                        <div className="divide-y divide-zinc-100 w-full">
                            {aggregatedPositions.map((pos) => {
                                const isExpanded = expandedPositionKey === pos.key;
                                const currentPrice = prices[pos.symbolName] ?? null;
                                const { pnl, pnlPercent } = calculatePositionPnL(pos, currentPrice);
                                const isBuy = pos.positionType === "buy";
                                const selectedLotIndex = pos.constituentTrades.findIndex((trade) => trade.id === selectedLots[pos.key]);
                                const activeLotIdx = selectedLotIndex >= 0 ? selectedLotIndex : 0;
                                const primaryTrade = pos.constituentTrades[activeLotIdx] ?? pos.primaryTrade;
                                const parsedOpenDate = parseCalendarDate(pos.openDate);

                                return (
                                    <div key={pos.key} className="hover:bg-zinc-50/80 transition-colors w-full">
                                        <div className="grid grid-cols-20 gap-2 px-3 py-3 items-center w-full">
                                            <div className="col-span-4 flex min-w-0 items-center gap-2">
                                                <button
                                                    type="button"
                                                    aria-expanded={isExpanded}
                                                    aria-label={`${isExpanded ? "Collapse" : "Expand"} ${pos.symbolName} position details`}
                                                    onClick={() => toggleExpanded(pos.key)}
                                                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
                                                >
                                                    {isExpanded ? (
                                                        <ChevronDown className="w-4 h-4" aria-hidden="true" />
                                                    ) : (
                                                        <ChevronRight className="w-4 h-4" aria-hidden="true" />
                                                    )}
                                                </button>
                                                <span className={`font-mono text-xs font-semibold shrink-0 ${isBuy ? "text-emerald-700" : "text-rose-700"}`}>
                                                    {isBuy ? "Long" : "Short"}
                                                </span>
                                                <div className="flex flex-col min-w-0">
                                                    <div className="flex items-center gap-1.5 min-w-0">
                                                        <span className="font-semibold text-[13px] text-zinc-900 truncate">
                                                            {pos.symbolName}
                                                        </span>
                                                        {pos.allEvents.length > 1 && (
                                                            <span className="text-xs text-zinc-500 shrink-0">
                                                                {pos.allEvents.length} events
                                                            </span>
                                                        )}
                                                    </div>
                                                    {parsedOpenDate && (
                                                        <span className="text-xs text-zinc-500 font-mono tabular-nums">
                                                            {new Intl.DateTimeFormat("en-US", { day: "2-digit", month: "short" }).format(parsedOpenDate)}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="col-span-3 text-center text-[13px] font-mono tabular-nums text-zinc-700 font-semibold">
                                                ${formatPrice(pos.avgEntryPrice)}
                                            </div>

                                            <div className="col-span-2 text-center text-[13px] font-mono tabular-nums text-zinc-700">
                                                {currentPrice !== null ? (
                                                    <span>${formatPrice(currentPrice)}</span>
                                                ) : (
                                                    <span className="text-xs text-zinc-600">{loading ? "Loading..." : "Unavailable"}</span>
                                                )}
                                            </div>

                                            <div className="col-span-2 text-right pr-3 text-[13px] font-mono tabular-nums text-zinc-700">
                                                {formatQty(pos.totalQuantity)}
                                            </div>

                                            <div className="col-span-3 text-right pr-3 text-[13px] font-mono tabular-nums">
                                                {pnl !== null && pnlPercent !== null ? (
                                                    <div className="flex flex-col items-end justify-center">
                                                        <span className={`font-semibold ${pnl > 0 ? "text-emerald-700" : pnl < 0 ? "text-rose-700" : "text-zinc-700"}`}>
                                                            {formatCurrency(pnl, true)}
                                                        </span>
                                                        <span className={`text-xs font-medium mt-0.5 ${
                                                            pnl > 0
                                                                ? "text-emerald-700"
                                                                : pnl < 0
                                                                ? "text-rose-700"
                                                                : "text-zinc-600"
                                                        }`}>
                                                            {pnlPercent > 0 ? "+" : ""}{pnlPercent.toFixed(2)}%
                                                        </span>
                                                    </div>
                                                ) : (
                                                    <span className="font-sans text-xs text-zinc-600">{loading ? "Loading..." : "Unavailable"}</span>
                                                )}
                                            </div>

                                            <div className="col-span-6 flex min-w-0 items-center justify-end gap-1.5 overflow-hidden">
                                        {pos.isMultiple && (
                                            <select
                                                aria-label={`Select lot for ${pos.symbolName}`}
                                                value={primaryTrade.id}
                                                onChange={(event) => setSelectedLots((lots) => ({ ...lots, [pos.key]: event.target.value }))}
                                                className="w-[100px] shrink-0 truncate rounded-md border border-zinc-200 bg-white px-1.5 py-1 text-xs text-zinc-700"
                                            >
                                                {pos.constituentTrades.map((trade, index) => (
                                                    <option key={trade.id} value={trade.id}>
                                                        Lot {index + 1}: {formatQty(trade.quantity || 0)} ({dayjs(trade.openDate).format("DD MMM")})
                                                    </option>
                                                ))}
                                            </select>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => {
                                                if (!primaryTrade) {
                                                    toast.error("No active primary lot found for this position.");
                                                    return;
                                                }
                                                setAdjustSheetState({ trade: primaryTrade, mode: "add" });
                                            }}
                                            className="px-2 py-1 text-xs font-medium rounded-md bg-white hover:bg-zinc-100 text-zinc-700 border border-zinc-200 flex items-center gap-1 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
                                            aria-label={`Add to ${pos.symbolName} position`}
                                        >
                                            <PlusCircle className="w-3.5 h-3.5" />
                                            <span>Add</span>
                                        </button>

                                        <Popover open={openManageMenuKey === pos.key} onOpenChange={(open) => setOpenManageMenuKey(open ? pos.key : null)}>
                                            <PopoverTrigger asChild>
                                                <button
                                                    type="button"
                                                    className="px-2 py-1 text-xs font-medium rounded-md bg-white hover:bg-zinc-100 text-zinc-700 border border-zinc-200 flex items-center gap-1 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
                                                    aria-label={`Manage ${pos.symbolName} position`}
                                                >
                                                    <span>Manage</span>
                                                    <ChevronDown className="w-3 h-3 text-zinc-500" />
                                                </button>
                                            </PopoverTrigger>
                                            <PopoverContent align="end" className="w-48 p-1.5 shadow-xl border border-zinc-200 rounded-lg bg-white">
                                                <div className="flex flex-col gap-0.5 text-xs">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setOpenManageMenuKey(null);
                                                            if (primaryTrade) {
                                                                setAdjustSheetState({ trade: primaryTrade, mode: "reduce" });
                                                            }
                                                        }}
                                                        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-zinc-700 hover:bg-amber-50 hover:text-amber-800 transition-colors text-left cursor-pointer"
                                                    >
                                                        <MinusCircle className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
                                                        <span>{pos.isMultiple ? `Reduce Lot ${activeLotIdx + 1}` : "Reduce Position"}</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setOpenManageMenuKey(null);
                                                            if (primaryTrade) {
                                                                setAdjustSheetState({ trade: primaryTrade, mode: "close" });
                                                            }
                                                        }}
                                                        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-zinc-700 hover:bg-rose-50 hover:text-rose-800 transition-colors text-left cursor-pointer"
                                                    >
                                                        <XCircle className="w-3.5 h-3.5 text-rose-700" aria-hidden="true" />
                                                        <span>{pos.isMultiple ? `Close Lot ${activeLotIdx + 1}` : "Close Position"}</span>
                                                    </button>

                                                    <div className="my-1 border-t border-zinc-100" />

                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setOpenManageMenuKey(null);
                                                            if (primaryTrade) {
                                                                setEditInitialTrade(primaryTrade);
                                                            }
                                                        }}
                                                        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-zinc-700 hover:bg-zinc-100 transition-colors text-left cursor-pointer"
                                                        title="Correct raw opening baseline"
                                                    >
                                                        <Pencil className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" />
                                                        <span>Edit initial entry</span>
                                                    </button>

                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setOpenManageMenuKey(null);
                                                            if (primaryTrade) {
                                                                setTradeNotesTrade(primaryTrade);
                                                            }
                                                        }}
                                                        className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-zinc-700 hover:bg-zinc-100 transition-colors text-left cursor-pointer"
                                                    >
                                                        <div className="flex items-center gap-2">
                                                            <BookOpen className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" />
                                                            <span>Trade Notes</span>
                                                        </div>
                                                        {primaryTrade?.notes && parseTradeNotes(primaryTrade.notes, primaryTrade.openDate, primaryTrade.id).length > 0 && (
                                                            <span className="text-xs font-medium text-amber-700">
                                                                {parseTradeNotes(primaryTrade.notes, primaryTrade.openDate, primaryTrade.id).length}
                                                            </span>
                                                        )}
                                                    </button>

                                                    <div className="my-1 border-t border-zinc-100" />

                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setOpenManageMenuKey(null);
                                                            if (primaryTrade) {
                                                                setTradeToDelete(primaryTrade);
                                                                setDeleteDialogOpen(true);
                                                            }
                                                        }}
                                                        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-rose-700 hover:bg-rose-50 transition-colors text-left cursor-pointer"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5 text-rose-600" aria-hidden="true" />
                                                        <span>{pos.isMultiple ? `Delete Lot ${activeLotIdx + 1}` : "Delete Trade"}</span>
                                                    </button>
                                                </div>
                                            </PopoverContent>
                                        </Popover>
                                    </div>
                                </div>

                                {isExpanded && (
                                    <div className="bg-zinc-50 border-t border-zinc-100 px-3 py-3 space-y-4">
                                        <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-white border border-zinc-200 rounded-md">
                                            <div className="flex items-center gap-2">
                                                <span className="text-xs font-medium text-zinc-600">Actions</span>
                                                {pos.isMultiple ? (
                                                    <span className="text-xs text-zinc-600">
                                                        Selected: <strong className="font-mono text-zinc-900">Lot {activeLotIdx + 1}</strong> ({formatQty(primaryTrade.quantity || 0)} units) · actions apply to this lot
                                                    </span>
                                                ) : (
                                                    <span className="text-xs text-zinc-500 font-mono">
                                                        Lot {primaryTrade.id.slice(0, 8)}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => setAdjustSheetState({ trade: primaryTrade, mode: "add" })}
                                                    className="px-2.5 py-1 text-xs font-medium rounded-md bg-white hover:bg-zinc-100 text-zinc-700 border border-zinc-200 flex items-center gap-1 transition-colors"
                                                >
                                                    <PlusCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                                    <span>Add</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setAdjustSheetState({ trade: primaryTrade, mode: "reduce" })}
                                                    className="px-2.5 py-1 text-xs font-medium rounded-md bg-white hover:bg-zinc-100 text-zinc-700 border border-zinc-200 flex items-center gap-1 transition-colors"
                                                >
                                                    <MinusCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                                    <span>Reduce</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setAdjustSheetState({ trade: primaryTrade, mode: "close" })}
                                                    className="px-2.5 py-1 text-xs font-medium rounded-md bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 flex items-center gap-1 transition-colors"
                                                >
                                                    <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                                                    <span>Close</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => setEditInitialTrade(primaryTrade)}
                                                    className="px-2 py-1 text-xs font-medium rounded-md bg-white hover:bg-zinc-100 text-zinc-700 flex items-center gap-1 transition-colors border border-zinc-200"
                                                >
                                                    <Pencil className="w-3 h-3" aria-hidden="true" />
                                                    <span>Edit entry</span>
                                                </button>
                                            </div>
                                        </div>

                                        {pos.isMultiple && (
                                            <div className="space-y-1.5">
                                                <div className="flex items-center gap-1.5">
                                                    <Layers className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" />
                                                    <h4 className="text-xs font-medium text-zinc-600">
                                                        Lots · {pos.constituentTrades.length} (click to select)
                                                    </h4>
                                                </div>
                                                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                                                    {pos.constituentTrades.map((trade, idx) => {
                                                        const isSelectedLot = trade.id === primaryTrade.id;
                                                        return (
                                                            <button
                                                                type="button"
                                                                key={trade.id}
                                                                onClick={() => setSelectedLots((lots) => ({ ...lots, [pos.key]: trade.id }))}
                                                                aria-pressed={isSelectedLot}
                                                                className={`text-left p-2.5 rounded-md text-xs font-mono space-y-1 transition-colors border ${
                                                                    isSelectedLot
                                                                        ? "bg-zinc-50 border-zinc-900 ring-1 ring-zinc-900"
                                                                        : "bg-white border-zinc-200 hover:border-zinc-300"
                                                                }`}
                                                            >
                                                                <div className="flex items-center justify-between gap-2 text-zinc-500">
                                                                    <span className="truncate font-semibold text-zinc-700">
                                                                        Lot {idx + 1} · {dayjs(trade.openDate).format("DD MMM YYYY")}
                                                                    </span>
                                                                    <span className="text-zinc-500 shrink-0">{trade.openTime || "00:00"}</span>
                                                                </div>
                                                                <div className="flex items-baseline justify-between">
                                                                    <span className="font-semibold text-zinc-800">{formatQty(trade.quantity || 0)} units</span>
                                                                    <span className="text-zinc-600">@ ${formatPrice(trade.entryPrice || 0)}</span>
                                                                </div>
                                                                <div className="text-xs text-zinc-500 text-right">
                                                                    Cost {formatCurrency((Number(trade.quantity) || 0) * (Number(trade.entryPrice) || 0))}
                                                                </div>
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        )}

                                        <div className="space-y-1.5">
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-1.5">
                                                    <Calendar className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" />
                                                    <h4 className="text-xs font-medium text-zinc-600">
                                                        Timeline · {pos.allEvents.length} {pos.allEvents.length === 1 ? "event" : "events"}
                                                    </h4>
                                                </div>
                                                <span className="text-xs font-medium text-zinc-500 font-mono">
                                                    {formatQty(pos.totalQuantity)} units · VWAP ${formatPrice(pos.avgEntryPrice)}
                                                </span>
                                            </div>

                                            <div className="space-y-1.5">
                                                {pos.allEvents.map((event, index) => {
                                                    const isScaleIn = event.eventType === "add" || event.isInitialOpen;
                                                    const isFullClose = event.eventType === "close";
                                                    const parsedEventDate = parseCalendarDate(event.date);
                                                    const lotIndex = pos.isMultiple
                                                        ? pos.constituentTrades.findIndex((t) => t.id === event.tradeId)
                                                        : -1;
                                                    const hasPersistedEventId = Boolean(
                                                        !event.isInitialOpen &&
                                                        event.id &&
                                                        !event.id.startsWith(`event-${event.tradeId}-`)
                                                    );

                                                    return (
                                                        <div 
                                                            key={event.id || index}
                                                            className="grid grid-cols-12 gap-2 py-2 text-xs font-mono tabular-nums bg-white rounded-md px-3 border border-zinc-200 items-center"
                                                        >
                                                            <div className="col-span-3 text-zinc-600 font-sans">
                                                                {parsedEventDate
                                                                    ? new Intl.DateTimeFormat("en-US", {
                                                                          day: "2-digit",
                                                                          month: "short",
                                                                          year: "numeric",
                                                                      }).format(parsedEventDate)
                                                                    : event.date}
                                                                <span className="ml-1 text-xs text-zinc-500 font-mono">{event.time}</span>
                                                                {lotIndex >= 0 && (
                                                                    <span className="ml-1.5 text-xs font-mono text-zinc-600">
                                                                        · Lot {lotIndex + 1}
                                                                    </span>
                                                                )}
                                                            </div>

                                                            <div className="col-span-3 text-zinc-700">
                                                                <span className="text-zinc-600">@ </span>
                                                                ${formatPrice(event.price)}
                                                            </div>

                                                            <div className="col-span-3">
                                                                {event.isInitialOpen ? (
                                                                    <span className="text-xs font-medium text-zinc-600">
                                                                        {formatQty(event.quantity)} (Open)
                                                                    </span>
                                                                ) : isScaleIn ? (
                                                                    <span className="text-xs font-medium text-emerald-700">
                                                                        +{formatQty(event.quantity)} (Add)
                                                                    </span>
                                                                ) : isFullClose ? (
                                                                    <span className="text-xs font-medium text-rose-700">
                                                                        -{formatQty(event.quantity)} (Close)
                                                                    </span>
                                                                ) : (
                                                                    <span className="text-xs font-medium text-amber-700">
                                                                        -{formatQty(event.quantity)} (Reduce)
                                                                    </span>
                                                                )}
                                                            </div>

                                                            <div className="col-span-3 flex items-center gap-1.5 justify-end font-semibold">
                                                                {event.result !== undefined && event.result !== 0 ? (
                                                                    <span className={event.result > 0 ? "text-emerald-700" : "text-rose-700"}>
                                                                        {formatCurrency(event.result, true)}
                                                                    </span>
                                                                ) : (
                                                                    <span className="font-normal text-zinc-600">—</span>
                                                                )}
                                                                {hasPersistedEventId && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            setEventToDelete({ event, symbolName: pos.symbolName });
                                                                        }}
                                                                        className="ml-1 flex h-6 w-6 items-center justify-center rounded text-zinc-500 transition-colors hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                                                                        aria-label={`Delete ${event.eventType} event for ${pos.symbolName}`}
                                                                    >
                                                                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                        </div>
                    </div>
                </div>
                <p className="text-xs text-zinc-500 px-1 xl:hidden">
                    Scroll horizontally inside the table to view entry price, mark price, and quantity.
                </p>
            </div>

            {/* Delete Trade Confirmation Dialog */}
            {tradeToDelete && (
                <DeleteTradeDialog
                    isOpen={deleteDialogOpen}
                    onOpenChange={(open) => {
                        setDeleteDialogOpen(open);
                        if (!open) setTradeToDelete(null);
                    }}
                    symbolName={tradeToDelete.symbolName}
                    message={`Are you sure you want to delete "${tradeToDelete.symbolName}" (${formatQty(tradeToDelete.quantity || 0)} shares opened ${dayjs(tradeToDelete.openDate).format("DD MMM YYYY")})?`}
                    onConfirm={async () => {
                        return handleDeleteOpenTrade(tradeToDelete.id);
                    }}
                />
            )}

            {/* Delete Timeline Adjustment Event Confirmation Dialog */}
            {eventToDelete && (
                <DeleteTradeDialog
                    isOpen={Boolean(eventToDelete)}
                    onOpenChange={(open) => {
                        if (!open) setEventToDelete(null);
                    }}
                    symbolName={eventToDelete.symbolName}
                    message={`Are you sure you want to delete this ${eventToDelete.event.eventType} event (${formatQty(eventToDelete.event.quantity)} units @ $${formatPrice(eventToDelete.event.price)} on ${eventToDelete.event.date})?`}
                    onConfirm={async () => {
                        const { event } = eventToDelete;
                        if (!event.id) return false;
                        try {
                            const res = await deletePositionEvent(event.tradeId, event.id);
                            if (res?.updatedTrade) {
                                dispatch(updateTradeInList(res.updatedTrade));
                                dispatch(updateTradeInFilteredList(res.updatedTrade));
                                toast.success("Adjustment event deleted!");
                                return true;
                            }
                            toast.error(res?.message || "Failed to delete adjustment event.");
                            return false;
                        } catch {
                            toast.error("Failed to delete adjustment event.");
                            return false;
                        }
                    }}
                />
            )}

            {/* Adjust Position Sheet (Add / Reduce / Close) */}
            {adjustSheetState && (
                <Sheet 
                    open={!!adjustSheetState} 
                    onOpenChange={(open) => {
                        if (!open) setAdjustSheetState(null);
                    }}
                >
                    <SheetContent>
                        <TradeDialog
                            editMode={true}
                            existingTrade={adjustSheetState.trade}
                            initialTab="adjust-position"
                            initialAdjustMode={adjustSheetState.mode}
                            onRequestClose={() => setAdjustSheetState(null)}
                        />
                    </SheetContent>
                </Sheet>
            )}

            {/* Edit Initial Trade Record Sheet (Baseline) */}
            {editInitialTrade && (
                <Sheet 
                    open={!!editInitialTrade} 
                    onOpenChange={(open) => {
                        if (!open) setEditInitialTrade(null);
                    }}
                >
                    <SheetContent>
                        <TradeDialog
                            editMode={true}
                            existingTrade={editInitialTrade}
                            initialTab="open-details"
                            onRequestClose={() => setEditInitialTrade(null)}
                        />
                    </SheetContent>
                </Sheet>
            )}

            {/* Trade Notes Sheet */}
            {tradeNotesTrade && (
                <Sheet 
                    open={!!tradeNotesTrade} 
                    onOpenChange={(open) => {
                        if (!open) setTradeNotesTrade(null);
                    }}
                >
                    <SheetContent>
                        <TradeDialog
                            editMode={true}
                            existingTrade={tradeNotesTrade}
                            initialTab="notes"
                            onRequestClose={() => setTradeNotesTrade(null)}
                        />
                    </SheetContent>
                </Sheet>
            )}
        </div>
    );
};

export default OpenTradesTable;
