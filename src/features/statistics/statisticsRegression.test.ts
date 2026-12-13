import assert from "node:assert/strict";
import { test } from "node:test";
import type { Trades } from "@/types";
import { getAnalyticsCloses, getOtherDataForGridPageOne } from "./getDataForSummary";
import { getOtherDataForGridPageTwo } from "./getDataForDetails";
import { getAnalyticsRange } from "./analyticsRange";

const campaign: Trades = {
    id: "isolated", notes: undefined, symbolName: "TEST", positionType: "buy",
    openDate: "2026-01-05", openTime: "09:00", isActiveTrade: false, rating: 0,
    closeDate: "2026-01-07", closeTime: "09:00", result: "999",
    closeEvents: [
        { id: "add", date: "2026-01-05", time: "10:00", quantityChange: 1, result: 500, eventType: "add" },
        { id: "partial", date: "2026-01-05", time: "15:00", quantityChange: -1, result: 20, eventType: "reduce" },
        { id: "final", date: "2026-01-07", time: "09:00", quantityChange: -1, result: -5, eventType: "close" },
    ],
};

test("realized profit and loss sums every exit by instrument and weekday without counting adds", () => {
    const other = { ...campaign, id: "other", symbolName: "OTHER", closeEvents: [
        { id: "win", date: "2026-01-06", time: "10:00", quantityChange: -1, result: 7, eventType: "reduce" as const },
        { id: "flat", date: "2026-01-06", time: "11:00", quantityChange: -1, result: 0, eventType: "reduce" as const },
    ] };
    const { performance } = getOtherDataForGridPageTwo([campaign, other], undefined);
    assert.deepEqual([performance.gains, performance.losses, performance.net], [27, -5, 22]);
    assert.deepEqual(performance.instruments.map(({ symbol, net, count }) => [symbol, net, count]), [["TEST", 15, 2], ["OTHER", 7, 2]]);
    assert.deepEqual(performance.weekdays.find((row) => row.day === "Tue"), { day: "Tue", gains: 7, losses: 0, net: 7, count: 2 });
    assert.deepEqual(performance.exits.map((row) => row.symbol), ["TEST", "OTHER", "TEST", "OTHER"]);
    const scoped = getOtherDataForGridPageTwo([campaign, other], undefined, { start: new Date(2026, 0, 6), end: new Date(2026, 0, 6, 23, 59) }).performance;
    assert.deepEqual([scoped.gains, scoped.losses, scoped.net], [7, 0, 7]);
    assert.equal(scoped.instruments.length, 1);
});

test("holding duration uses each realized event, including partial closes of open campaigns", () => {
    const range = { start: new Date(2026, 0, 5), end: new Date(2026, 0, 6) };
    assert.equal(getOtherDataForGridPageOne([campaign], range).chartSix.averageTimeInBuyPosition, 6);
    const open = { ...campaign, closeDate: undefined, closeTime: undefined, closeEvents: campaign.closeEvents!.slice(0, 2) };
    assert.equal(getOtherDataForGridPageOne([open], range).chartSix.averageTimeInBuyPosition, 6);
    assert.equal(getOtherDataForGridPageOne([campaign]).chartSix.averageTimeInBuyPosition, 27);
});

test("date-only closes do not dilute the mean of known holding durations", () => {
    const dateOnly = { ...campaign, id: "date-only", closeEvents: undefined, closeTime: undefined, result: "0" };
    assert.equal(getOtherDataForGridPageOne([campaign, dateOnly]).chartSix.averageTimeInBuyPosition, 27);
});

test("missing capital does not erase event-based Details charts", () => {
    const details = getOtherDataForGridPageTwo([campaign], undefined);
    assert.deepEqual(details.chartThree.results, [20, -5]);
    assert.equal(details.chartTwo.topTrades.reduce((sum, item) => sum + item.value, 0), 2);
    assert.deepEqual(details.chartOne.capitalChanges, []);
});

test("capital comparison stops at the selected end and keeps intraday ordering", () => {
    const range = { start: new Date(2026, 0, 5, 9), end: new Date(2026, 0, 5, 15) };
    const values = getOtherDataForGridPageTwo([campaign], "1000", range).chartOne.capitalChanges;
    assert.deepEqual(values, [1000, 1000, 1000, 1000, 1000, 1020]);
});

test("invalid calendar dates and times are excluded even for All time", () => {
    for (const [date, time] of [["bad", "09:00"], ["2026-02-30", "09:00"], ["2026-01-05", "25:00"]]) {
        const invalid = { ...campaign, closeEvents: [{ ...campaign.closeEvents![1], date, time }] };
        assert.deepEqual(getAnalyticsCloses([invalid]), []);
        assert.deepEqual(getAnalyticsCloses([{ ...invalid, closeEvents: undefined, closeDate: date, closeTime: time }]), []);
    }
});

test("month ranges clamp month ends, handle leap years, and preserve the clock argument", () => {
    for (const [now, key, expected] of [
        [new Date(2026, 2, 31, 12), "1M", new Date(2026, 1, 28)],
        [new Date(2024, 2, 31, 12), "1M", new Date(2024, 1, 29)],
        [new Date(2026, 4, 31, 12), "3M", new Date(2026, 1, 28)],
        [new Date(2026, 7, 31, 12), "6M", new Date(2026, 1, 28)],
        [new Date(2026, 0, 31, 12), "1M", new Date(2025, 11, 31)],
        [new Date(2026, 2, 31, 12), "YTD", new Date(2026, 0, 1)],
    ] as const) {
        const original = now.getTime();
        const range = getAnalyticsRange(key, now)!;
        assert.equal(range.start!.getTime(), expected.getTime());
        assert.equal(range.end!.getTime(), original);
        assert.equal(now.getTime(), original);
    }
    assert.equal(getAnalyticsRange("ALL"), undefined);
});

test("Summary and Details share inclusive event boundaries without parent-PnL duplication", () => {
    const range = { start: new Date(2026, 0, 5, 15), end: new Date(2026, 0, 7, 9) };
    const closes = getAnalyticsCloses([campaign], range);
    assert.deepEqual(closes.map(close => close.id), ["partial", "final"]);
    assert.equal(closes.reduce((sum, close) => sum + close.result, 0), 15);
    const summary = getOtherDataForGridPageOne([campaign], range);
    const details = getOtherDataForGridPageTwo([campaign], "1000", range);
    assert.equal(summary.chartOne.allPositions, 2);
    assert.equal(summary.chartOne.succesfullPositions, 50);
    assert.equal(summary.chartFour.averageBuyPositionsPerMonth, 2,
        "the selected period, rather than the parent's opening date or current clock, defines the monthly denominator");
    assert.deepEqual(details.chartThree.results, [20, -5]);
    assert.equal(details.chartOne.capitalChanges.at(-1), 1015);
    assert.equal(details.chartFour.reduce((sum, series) => sum + series.data.reduce((n, value) => n + value, 0), 0), 2);
});
