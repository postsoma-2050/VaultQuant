import { Trades } from "@/types";
import { getCloseEventResult, parseRealizedResult } from "@/features/calendar/realizedResult";

interface DensePoint {
    date: Date;
    timeStr: string;
    result: number;
    symbolName: string;
}

export interface AnalyticsRange {
    start?: Date;
    end?: Date;
}

export type AnalyticsClose = {
    id: string;
    date: string;
    time: string;
    result: number;
    symbolName: string;
    positionType: string;
    source: "event" | "legacy";
    trade: Trades;
};

/** Parses a local date & time without UTC time-zone shifts. */
export function parseStatisticsDate(dateStr: string, timeStr: string = "00:00"): Date {
    const datePart = (dateStr || "").split("T")[0];
    const timeClean = (timeStr || "00:00").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart) || !/^\d{1,2}:\d{2}(:\d{2})?$/.test(timeClean)) {
        return new Date(NaN);
    }
    const [y, m, d] = datePart.split("-").map(Number);
    const [h, min, sec = 0] = timeClean.split(":").map(Number);
    if (h > 23 || min > 59 || sec > 59) return new Date(NaN);
    const date = new Date(y, m - 1, d, h, min, sec);
    return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d
        ? date : new Date(NaN);
}

export function isDateInAnalyticsRange(date: Date, range?: AnalyticsRange): boolean {
    if (!Number.isFinite(date.getTime())) return false;
    if (!range?.start && !range?.end) return true;
    if (range.start && date < range.start) return false;
    if (range.end && date > range.end) return false;
    return true;
}

export function getAnalyticsCloses(
    trades: Trades[],
    range?: AnalyticsRange
): AnalyticsClose[] {
    const closes: AnalyticsClose[] = [];

    for (const trade of trades) {
        if (trade.closeEvents && trade.closeEvents.length > 0) {
            for (const [index, event] of trade.closeEvents.entries()) {
                if (!event.date) continue;
                const result = getCloseEventResult(event);
                if (result === undefined) continue;

                const date = parseStatisticsDate(event.date, event.time);
                if (!isDateInAnalyticsRange(date, range)) continue;

                closes.push({
                    id: event.id || `${trade.id}-event-${index}`,
                    date: event.date,
                    time: event.time || "",
                    result,
                    symbolName: trade.symbolName,
                    positionType: trade.positionType,
                    source: "event",
                    trade,
                });
            }
        } else if (trade.closeDate) {
            const result = parseRealizedResult(trade.result);
            if (result === undefined) continue;
            const date = parseStatisticsDate(trade.closeDate, trade.closeTime);
            if (!isDateInAnalyticsRange(date, range)) continue;

            closes.push({
                id: `legacy-${trade.id}`,
                date: trade.closeDate,
                time: trade.closeTime || "",
                result,
                symbolName: trade.symbolName,
                positionType: trade.positionType,
                source: "legacy",
                trade,
            });
        }
    }

    return closes.sort((a, b) => {
        const dateDiff =
            parseStatisticsDate(a.date, a.time).getTime() -
            parseStatisticsDate(b.date, b.time).getTime();
        return dateDiff || a.time.localeCompare(b.time);
    });
}

/**
 * Scopes analytics by each realized event's own date. A parent campaign can
 * straddle a range boundary, so filtering the parent trade first is incorrect.
 */
export function scopeTradesToAnalyticsRange(
    trades: Trades[],
    range?: AnalyticsRange
): Trades[] {
    if (!range?.start && !range?.end) return trades;

    return trades.flatMap((trade) => {
        if (trade.closeEvents && trade.closeEvents.length > 0) {
            const closeEvents = trade.closeEvents.filter((event) => {
                if (!event.date) return false;
                const inRange = isDateInAnalyticsRange(
                    parseStatisticsDate(event.date, event.time),
                    range
                );
                return inRange && getCloseEventResult(event) !== undefined;
            });
            return closeEvents.length > 0 ? [{ ...trade, closeEvents }] : [];
        }

        if (trade.closeDate) {
            return parseRealizedResult(trade.result) !== undefined && isDateInAnalyticsRange(
                parseStatisticsDate(trade.closeDate, trade.closeTime),
                range
            )
                ? [trade]
                : [];
        }

        return isDateInAnalyticsRange(
            parseStatisticsDate(trade.openDate, trade.openTime),
            range
        )
            ? [trade]
            : [];
    });
}

export function getDataForSummaryChartGridPageOne(
    trades: Trades[],
    capital?: string | undefined,
    range?: AnalyticsRange
): { date: Date; capital: number; pnl: number; symbolName: string; sp500?: number }[] {
    if (!Array.isArray(trades) || trades.length === 0) {
        return [];
    }

    const initialCapital = parseFloat(capital || "0") || 0;
    const realisedEvents: DensePoint[] = getAnalyticsCloses(trades, range)
        .map((close) => ({
            date: parseStatisticsDate(close.date, close.time),
            timeStr: close.time,
            result: close.result,
            symbolName: close.symbolName,
        }));

    // Sort events chronologically (date, then time)
    realisedEvents.sort((a, b) => {
        const diff = a.date.getTime() - b.date.getTime();
        if (diff !== 0) return diff;
        return a.timeStr.localeCompare(b.timeStr);
    });

    if (realisedEvents.length === 0) {
        return [];
    }

    // Accumulate capital step-by-step
    let runningCapital = initialCapital;
    const resultArray: { date: Date; capital: number; pnl: number; symbolName: string }[] = [];

    for (const ev of realisedEvents) {
        runningCapital += ev.result;
        resultArray.push({
            date: ev.date,
            capital: runningCapital,
            pnl: ev.result,
            symbolName: ev.symbolName,
        });
    }

    const earliestCloseDate = resultArray[0].date;

    const resultArrayWithSP500 = resultArray.map((item) => {
        const msDiff = item.date.getTime() - earliestCloseDate.getTime();
        const yearsDiff = msDiff / (365.25 * 24 * 3600 * 1000);
        const spValue = initialCapital * Math.pow(1 + 0.1, yearsDiff);
        return {
            ...item,
            sp500: Math.floor(spValue),
        };
    });

    return resultArrayWithSP500;
}

export function getOtherDataForGridPageOne(
    trades: Trades[],
    range?: AnalyticsRange
) {
    const scopedTrades = scopeTradesToAnalyticsRange(trades, range);
    const analyticsCloses = getAnalyticsCloses(trades, range);
    if (scopedTrades.length === 0)
        return {
            chartOne: {
                succesfullPositions: 0,
                allPositions: 0,
            },
            chartTwo: {
                succesfullBuyPositions: 0,
                allBuyPositions: 0,
            },
            chartThree: {
                succesfullSellPositions: 0,
                allSellPositions: 0,
            },
            chartFour: {
                allBuyPositions: 0,
                averageBuyPositionsPerMonth: 0,
            },
            chartFive: {
                allSellPositions: 0,
                averageSellPositionsPerMonth: 0,
            },
            chartSix: {
                averageTimeInBuyPosition: 0,
                averageTimeInSellPosition: 0,
            },
            chartSeven: {
                sequenceProfitable: 0,
                sequenceLost: 0,
            },
        };

    const closedTrades = analyticsCloses;
    const closedBuyTrades = closedTrades.filter((trade) => trade.positionType === "buy");
    const closedSellTrades = closedTrades.filter((trade) => trade.positionType === "sell");

    const succesfullPositions = closedTrades.filter(
        (close) => close.result > 0
    ).length;
    const succesfullBuyPositions = closedBuyTrades.filter(
        (close) => close.result > 0
    ).length;
    const succesfullSellPositions = closedSellTrades.filter(
        (close) => close.result > 0
    ).length;

    // Use actual earliest openDate instead of relying on array order
    const earliestOpenDate = scopedTrades.reduce(
        (earliest, t) => (t.openDate < earliest ? t.openDate : earliest),
        scopedTrades[0]?.openDate || ""
    );
    const totalMonthFromFirstTrade = calculateMonthsDifference(earliestOpenDate, range);

    const averageTimeInBuyPosition = averageHoldingHours(closedBuyTrades);
    const averageTimeInSellPosition = averageHoldingHours(closedSellTrades);

    const sequenceProfitLost = sequenceOfProfitableLostCloses(analyticsCloses);

    return {
        chartOne: {
            succesfullPositions: Math.floor(
                (succesfullPositions / (closedTrades.length || 1)) * 100
            ),
            allPositions: closedTrades.length,
        },
        chartTwo: {
            succesfullBuyPositions: Math.floor(
                (succesfullBuyPositions / (closedBuyTrades.length || 1)) * 100
            ),
            allBuyPositions: closedBuyTrades.length,
        },
        chartThree: {
            succesfullSellPositions: Math.floor(
                (succesfullSellPositions / (closedSellTrades.length || 1)) * 100
            ),
            allSellPositions: closedSellTrades.length,
        },
        // Using closed counts so Win Rate denominators are consistent
        chartFour: {
            allBuyPositions: closedBuyTrades.length,
            averageBuyPositionsPerMonth: formatMonthlyAverage(closedBuyTrades.length, totalMonthFromFirstTrade || 1),
        },
        chartFive: {
            allSellPositions: closedSellTrades.length,
            averageSellPositionsPerMonth: formatMonthlyAverage(closedSellTrades.length, totalMonthFromFirstTrade || 1),
        },
        chartSix: {
            averageTimeInBuyPosition,
            averageTimeInSellPosition,
        },
        chartSeven: {
            sequenceProfitable: sequenceProfitLost.profitable,
            sequenceLost: sequenceProfitLost.lost,
        },
    };
}

function formatMonthlyAverage(count: number, months: number): number {
    if (count <= 0) return 0;
    const raw = count / Math.max(1, months);
    if (raw < 0.1) return Math.round(raw * 100) / 100;
    return Math.round(raw * 10) / 10;
}

function calculateMonthsDifference(openDateString: string, range?: AnalyticsRange) {
    const openDate = range?.start ?? parseStatisticsDate(openDateString);
    const today = range?.end ?? new Date();
    if (!Number.isFinite(openDate.getTime()) || !Number.isFinite(today.getTime())) return 1;

    const yearDifference = today.getFullYear() - openDate.getFullYear();
    const monthDifference = today.getMonth() - openDate.getMonth();

    const totalMonths = yearDifference * 12 + monthDifference;

    return Math.max(1, totalMonths);
}

function averageHoldingHours(closes: AnalyticsClose[]): number {
    const durations = closes.flatMap((close) => {
        if (!close.time.trim() || !close.trade.openTime?.trim()) return [];
        const opened = parseStatisticsDate(close.trade.openDate, close.trade.openTime);
        const closed = parseStatisticsDate(close.date, close.time);
        const hours = (closed.getTime() - opened.getTime()) / 3600000;
        return Number.isFinite(hours) && hours >= 0 ? [hours] : [];
    });
    return durations.length ? Math.floor(durations.reduce((sum, hours) => sum + hours, 0) / durations.length) : 0;
}

function sequenceOfProfitableLostCloses(closes: AnalyticsClose[]) {
    if (closes.length === 0) return { profitable: 0, lost: 0 };

    const sortedTrades = [...closes].sort((a, b) => {
        const dateA = parseStatisticsDate(a.date, a.time).getTime();
        const dateB = parseStatisticsDate(b.date, b.time).getTime();
        return dateA - dateB;
    });

    let profitableTemp = 0;
    let lostTemp = 0;

    const sequences = {
        profitable: 0,
        lost: 0,
    };

    for (let i = 0; i < sortedTrades.length; i++) {
        // Break-even (result === 0) is treated as a loss to keep streak definition
        // unambiguous: only strictly positive results extend a win streak.
        if (sortedTrades[i].result > 0) {
            profitableTemp++;

            sequences.lost = Math.max(sequences.lost, lostTemp);
            lostTemp = 0;
        } else {
            lostTemp++;

            sequences.profitable = Math.max(
                sequences.profitable,
                profitableTemp
            );
            profitableTemp = 0;
        }
    }

    sequences.profitable = Math.max(sequences.profitable, profitableTemp);
    sequences.lost = Math.max(sequences.lost, lostTemp);
    return sequences;
}
