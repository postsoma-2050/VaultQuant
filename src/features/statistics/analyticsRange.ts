import type { AnalyticsRange } from "./getDataForSummary";

export type RangeKey = "1M" | "3M" | "6M" | "YTD" | "ALL";

export function getAnalyticsRange(range: RangeKey, now = new Date()): AnalyticsRange | undefined {
    if (range === "ALL") return undefined;
    if (range === "YTD") return { start: new Date(now.getFullYear(), 0, 1), end: now };
    const months = Number(range.slice(0, -1));
    const start = new Date(now.getFullYear(), now.getMonth() - months, 1);
    const lastDay = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
    start.setDate(Math.min(now.getDate(), lastDay));
    return { start, end: now };
}
