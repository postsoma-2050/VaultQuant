import { ChevronRight } from "lucide-react";
import { TradeDisplayItem } from "@/features/calendar/getClosedTradesForDay";
import { isActiveOpenTrade } from "@/features/positions/aggregatePositions";
import { Trades } from "@/types";

interface TradeListProps {
    trades?: Trades[];
    displayItems?: TradeDisplayItem[];
    title: string;
    type: "open" | "closed" | "all";
    onSelectTrade?: (trade: Trades) => void;
}

export const TradeList = ({ trades, displayItems, title, type, onSelectTrade }: TradeListProps) => {
    // Convert trades to display items if displayItems not provided
    const items: TradeDisplayItem[] = displayItems || (trades || []).map((t) => ({
        id: t.id,
        tradeId: t.id,
        symbolName: t.symbolName,
        positionType: t.positionType,
        eventType: type === "open" ? "open" : "close",
        quantity: t.quantity,
        entryPrice: t.entryPrice,
        price: t.sellPrice || t.entryPrice,
        result: Number(t.result) || 0,
        time: t.openTime,
        isPartialClose: false,
        originalTrade: t,
    }));

    if (items.length === 0) return null;

    return (
        <div className="border border-zinc-200 rounded-lg overflow-hidden bg-white shadow-2xs">
            {/* Header */}
            <div className="flex items-center justify-between px-3.5 py-2 bg-zinc-50 border-b border-zinc-200">
                <h4 className="text-xs font-semibold text-zinc-700">
                    {title}
                </h4>
                <span className="text-xs font-mono font-medium text-zinc-600 tabular-nums bg-zinc-200/70 px-2 py-0.5 rounded-full">
                    {items.length}
                </span>
            </div>
            
            {/* Body */}
            <div className="divide-y divide-zinc-100 max-h-[240px] overflow-y-auto overscroll-contain">
                {items.map((item) => {
                    const isBuy = item.positionType === "buy";
                    const isScaleIn = item.eventType === "add" || item.eventType === "open";
                    const isReduce = item.eventType === "reduce";
                    const isClose = item.eventType === "close";

                    const rowContent = (
                        <>
                            <div className="flex items-center gap-2 min-w-0">
                                <span
                                    className={`shrink-0 text-xs h-5 w-5 rounded font-mono font-semibold flex items-center justify-center ${
                                        isBuy ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-rose-50 text-rose-700 border border-rose-200"
                                    }`}
                                >
                                    {isBuy ? "L" : "S"}
                                </span>
                                <div className="flex flex-col min-w-0">
                                    <div className="flex items-center gap-1.5">
                                        <span className="font-semibold text-[13px] text-zinc-900 truncate" translate="no">
                                            {item.symbolName}
                                        </span>
                                        {item.eventType === "open" && (
                                            isActiveOpenTrade(item.originalTrade) ? (
                                                <span className="shrink-0 text-xs px-1.5 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200 font-medium">
                                                    Open
                                                </span>
                                            ) : (
                                                <span className="shrink-0 text-xs px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-700 border border-zinc-200 font-medium">
                                                    Entry
                                                </span>
                                            )
                                        )}
                                        {item.eventType === "add" && (
                                            <span className="shrink-0 text-xs px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">
                                                Add
                                            </span>
                                        )}
                                        {isReduce && (
                                            <span className="shrink-0 text-xs px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-medium">
                                                Reduce
                                            </span>
                                        )}
                                        {isClose && (
                                            <span className="shrink-0 text-xs px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 font-medium">
                                                Close
                                            </span>
                                        )}
                                    </div>
                                    {item.time && (
                                        <span className="text-xs text-zinc-500 font-mono tabular-nums">
                                            {item.time}
                                        </span>
                                    )}
                                </div>
                            </div>

                            <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
                                {/* Quantity */}
                                <div className="text-right">
                                    <span className="text-xs text-zinc-500 block font-sans">Qty</span>
                                    <p className="font-semibold text-zinc-700 text-xs">
                                        {isScaleIn ? "+" : "-"}{Number(item.quantity ?? 0).toLocaleString()}
                                    </p>
                                </div>

                                {/* Price / Result */}
                                <div className="text-right min-w-[60px]">
                                    <span className="text-xs text-zinc-500 block font-sans">
                                        {item.result !== undefined ? "P&L" : "Price"}
                                    </span>
                                    {item.result !== undefined ? (
                                        <p className={`font-bold text-xs ${
                                            Number(item.result) > 0
                                                ? "text-emerald-700"
                                                : Number(item.result) < 0
                                                ? "text-rose-700"
                                                : "text-zinc-700"
                                        }`}>
                                            {Number(item.result) > 0 ? "+" : Number(item.result) < 0 ? "-" : ""}${Math.abs(Number(item.result)).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                        </p>
                                    ) : (
                                        <p className="font-medium text-zinc-700 text-xs">
                                            {item.price !== undefined && item.price !== "" && Number(item.price) > 0
                                                ? `$${Number(item.price).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`
                                                : "—"}
                                        </p>
                                    )}
                                </div>
                                {onSelectTrade && (
                                    <ChevronRight className="w-3.5 h-3.5 text-zinc-500 shrink-0" aria-hidden="true" />
                                )}
                            </div>
                        </>
                    );

                    if (onSelectTrade) {
                        return (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => onSelectTrade(item.originalTrade)}
                                className="w-full text-left flex items-center justify-between px-3.5 py-2.5 hover:bg-zinc-50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-zinc-400"
                            >
                                {rowContent}
                            </button>
                        );
                    }

                    return (
                        <div
                            key={item.id}
                            className="flex items-center justify-between px-3.5 py-2"
                        >
                            {rowContent}
                        </div>
                    );
                })}
            </div>
        </div>
    );
};
