import { Trades } from "@/types";
import dayjs from "dayjs";
import { getCloseEventResult, parseRealizedResult } from "./realizedResult";

export type CalendarEventType = "open" | "add" | "reduce" | "close";

// A unified display item for the calendar TradeList - supports open, add, reduce, close
export interface TradeDisplayItem {
    id: string;
    tradeId: string;
    symbolName: string;
    positionType: string;
    eventType: CalendarEventType;
    quantity?: string | number;
    entryPrice?: string | number;
    price?: string | number;
    result?: number;
    time?: string;
    isPartialClose?: boolean;
    originalTrade: Trades;
}

/**
 * Get all trade events (Open, Add, Reduce, Close) that happened on a specific day
 */
export function getCalendarEventsForDay(
    allTrades: Trades[],
    dayKey: string // format: "DD-MM-YYYY"
): TradeDisplayItem[] {
    const items: TradeDisplayItem[] = [];

    for (const trade of allTrades) {
        // 1. Initial Open Event
        if (trade.openDate) {
            const openDayKey = dayjs(trade.openDate).format("DD-MM-YYYY");
            if (openDayKey === dayKey) {
                const rawInitQty = Number(trade.openOtherDetails?.initialQty);
                const rawRemainingQty = Number(trade.quantity);
                const rawSoldQty = Number(trade.quantitySold);
                let initQty: string | number | undefined = trade.quantity;

                if (Number.isFinite(rawInitQty) && rawInitQty > 0) {
                    initQty = trade.openOtherDetails!.initialQty;
                } else if (Number.isFinite(rawRemainingQty) && rawRemainingQty > 0) {
                    initQty = trade.quantity;
                } else if (trade.closeEvents && trade.closeEvents.length > 0) {
                    const remaining = Number.isFinite(rawRemainingQty) ? rawRemainingQty : 0;
                    const eventDelta = trade.closeEvents.reduce((sum, ev) => {
                        const delta = ev.quantityChange !== undefined
                            ? Number(ev.quantityChange)
                            : ev.quantitySold !== undefined
                            ? -Math.abs(Number(ev.quantitySold))
                            : 0;
                        return sum + (Number.isFinite(delta) ? delta : 0);
                    }, 0);
                    const recovered = remaining - eventDelta;
                    initQty = recovered > 0 ? recovered : (Number.isFinite(rawSoldQty) && rawSoldQty > 0 ? trade.quantitySold : trade.quantity);
                } else if (Number.isFinite(rawSoldQty) && rawSoldQty > 0) {
                    initQty = trade.quantitySold;
                }

                const initPrice = trade.openOtherDetails?.initialEntryPrice || trade.entryPrice;
                items.push({
                    id: `open-${trade.id}`,
                    tradeId: trade.id,
                    symbolName: trade.symbolName,
                    positionType: trade.positionType,
                    eventType: "open",
                    quantity: initQty,
                    entryPrice: initPrice,
                    price: initPrice,
                    result: undefined,
                    time: trade.openTime || "00:00",
                    isPartialClose: false,
                    originalTrade: trade,
                });
            }
        }

        // 2. Adjustment Events (from closeEvents: add, reduce, close)
        if (trade.closeEvents && trade.closeEvents.length > 0) {
            for (let i = 0; i < trade.closeEvents.length; i++) {
                const event = trade.closeEvents[i];
                if (!event.date) continue;
                const eventDayKey = dayjs(event.date).format("DD-MM-YYYY");
                if (eventDayKey === dayKey) {
                    const qChange = event.quantityChange !== undefined 
                        ? event.quantityChange 
                        : (event.quantitySold !== undefined ? -event.quantitySold : 0);
                    const evQty = Math.abs(qChange > 0 ? qChange : (event.quantitySold || qChange));
                    const evPrice = event.price ?? event.sellPrice ?? trade.entryPrice;
                    
                    let detType: CalendarEventType = "reduce";
                    if (event.eventType) {
                        detType = event.eventType;
                    } else if (qChange > 0) {
                        detType = "add";
                    }

                    items.push({
                        id: event.id || `event-${trade.id}-${i}`,
                        tradeId: trade.id,
                        symbolName: trade.symbolName,
                        positionType: trade.positionType,
                        eventType: detType,
                        quantity: evQty,
                        entryPrice: trade.entryPrice,
                        price: evPrice,
                        result: getCloseEventResult(event),
                        time: event.time || "00:00",
                        isPartialClose: detType === "reduce",
                        originalTrade: trade,
                    });
                }
            }
        } else if (trade.closeDate) {
            // 3. Legacy Final Close (without closeEvents array)
            const closeDayKey = dayjs(trade.closeDate).format("DD-MM-YYYY");
            if (closeDayKey === dayKey) {
                const numericResult = parseRealizedResult(trade.result);
                if (numericResult !== undefined) {
                    items.push({
                        id: `close-${trade.id}`,
                        tradeId: trade.id,
                        symbolName: trade.symbolName,
                        positionType: trade.positionType,
                        eventType: "close",
                        quantity: trade.quantitySold || trade.quantity,
                        entryPrice: trade.entryPrice,
                        price: trade.sellPrice || trade.entryPrice,
                        result: numericResult,
                        time: trade.closeTime || "00:00",
                        isPartialClose: false,
                        originalTrade: trade,
                    });
                }
            }
        }
    }

    // Sort chronologically by time
    items.sort((a, b) => (a.time || "").localeCompare(b.time || ""));

    return items;
}

/**
 * Backward-compatible helper for retrieving closed/adjustment events for a day
 */
export function getClosedTradesForDay(
    allTrades: Trades[],
    dayKey: string
): TradeDisplayItem[] {
    return getCalendarEventsForDay(allTrades, dayKey).filter((e) => e.eventType !== "open");
}

/**
 * Backward-compatible helper for retrieving open events for a day
 */
export function getOpenTradesForDay(
    allTrades: Trades[],
    dayKey: string
): TradeDisplayItem[] {
    return getCalendarEventsForDay(allTrades, dayKey).filter((e) => e.eventType === "open");
}

