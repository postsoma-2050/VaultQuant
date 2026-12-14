import assert from "node:assert/strict";
import { test } from "node:test";
import type { Trades } from "@/types";
import type { Strategy } from "@/types/strategies.types";
import type { ReportType } from "@/types/tradeAI.types";
import { buildAIContext, getReportContext, validMarketPrice } from "./buildAIContext";
import { getAIReport } from "./getAiReport";
import { aggregateOpenPositions } from "@/features/positions/aggregatePositions";

const trade: Trades = {
    id: "campaign", symbolName: "LONG", positionType: "buy", quantity: "15", entryPrice: "150",
    openDate: "2026-01-01", openTime: "09:30", isActiveTrade: true, rating: 3, notes: "Entry rationale",
    strategyId: "s1", appliedOpenRules: [{ id: "r1", rule: "Wait for signal", satisfied: true, priority: "high" }],
    openOtherDetails: { initialQty: "10", initialEntryPrice: "100" },
    closeEvents: [
        { id: "add", date: "2026-01-02", time: "09:30", quantityChange: 10, price: 200, result: 0, eventType: "add" },
        { id: "reduce", date: "2026-01-03", time: "10:00", quantityChange: -5, price: 180, result: 150, eventType: "reduce" },
    ],
};
const strategy: Strategy = { id: "s1", strategyName: "Signal", description: "Recorded plan", openPositionRules: trade.appliedOpenRules!, closePositionRules: [] };
const snapshotTime = "2026-01-04T12:00:00Z";

test("multi-event remaining quantity, VWAP and realized reductions are distinct", () => {
    const data = buildAIContext([trade], { LONG: 180 }, [strategy], snapshotTime);
    assert.deepEqual(data.openPositions[0], {
        symbolName: "LONG", positionType: "buy", quantity: 15, entryPrice: 150, markPrice: 180,
        unrealizedPnL: 450, unrealizedPnLPercent: 20, positionValue: 2700,
    });
    assert.deepEqual(data.closedTrades.map((row) => [row.eventId, row.result, row.openTime, row.closeTime]), [["reduce", "150", "09:30", "10:00"]]);
    assert.equal(data.portfolioSummary.totalUnrealizedPnL, 450);
    assert.equal(data.portfolioSummary.totalPositionValue, 2700);
    assert.equal(data.portfolioSummary.totalUnrealizedPnLPercent, 20);
    assert.equal(data.trades[0].closeEvents?.length, 2);
    assert.deepEqual(data.trades[0].appliedOpenRules, strategy.openPositionRules);
    assert.equal(data.strategies[0].description, "Recorded plan");
    assert.equal(data.capturedAt, snapshotTime);
});

test("short positions reverse P/L without negating gross exposure", () => {
    const data = buildAIContext([{ ...trade, symbolName: "SHORT", positionType: "sell" }], { SHORT: 120 }, []);
    assert.equal(data.openPositions[0].unrealizedPnL, 450);
    assert.equal(data.openPositions[0].unrealizedPnLPercent, 20);
    assert.equal(data.portfolioSummary.totalPositionValue, 1800);
});

test("active position eligibility matches aggregateOpenPositions including legacy flags", () => {
    const candidates = [trade,
        { ...trade, id: "inactive", isActiveTrade: false },
        ...["0", "-1", "NaN", "Infinity", "", undefined].map((quantity, index) => ({ ...trade, id: `bad-${index}`, quantity })),
        { ...trade, id: "closed", closeDate: "2026-01-05" },
        { ...trade, id: "legacy", isActiveTrade: undefined as unknown as boolean },
    ];
    const data = buildAIContext(candidates, { LONG: 180 }, []);
    assert.equal(data.openPositions.length, 2);
    assert.equal(data.portfolioSummary.totalPositionValue, 5400);
    assert.equal(data.portfolioSummary.totalOpenPositions, aggregateOpenPositions(candidates).flatMap((position) => position.constituentTradeIds).length);
    assert.equal(data.portfolioSummary.unpricedPositions, 0);
});

test("historical symbol casing and whitespace match canonical quotes without rewriting the ledger", () => {
    for (const [symbol, quoteSymbol] of [[" long ", "LONG"], ["LONG", "long"], ["LoNg", " Long "]]) {
        const data = buildAIContext([{ ...trade, symbolName: symbol }], { [quoteSymbol]: 180 }, []);
        assert.equal(data.openPositions[0].symbolName, "LONG");
        assert.equal(data.openPositions[0].markPrice, 180);
        assert.equal(data.openPositions[0].unrealizedPnL, 450);
        assert.equal(data.trades[0].symbolName, symbol);
    }
});

test("missing, nonfinite, nonpositive quotes and invalid cost never become flat P/L", () => {
    for (const price of [undefined, null, 0, -1, NaN, Infinity]) {
        const context = buildAIContext([trade], { LONG: price as number }, []);
        assert.equal(context.openPositions[0].markPrice, null);
        assert.equal(context.openPositions[0].unrealizedPnL, null);
        assert.equal(context.portfolioSummary.totalUnrealizedPnL, null);
        assert.equal(context.portfolioSummary.totalPositionValue, null);
        assert.equal(context.portfolioSummary.totalUnrealizedPnLPercent, null);
        assert.equal(context.portfolioSummary.unpricedPositions, 1);
        assert.equal(context.closedTrades[0].result, "150", "realized P/L is independent of quotes");
    }
    for (const entryPrice of [undefined, "", " ", "invalid", "0", "Infinity"]) {
        assert.equal(buildAIContext([{ ...trade, entryPrice }], { LONG: 180 }, []).openPositions[0].unrealizedPnL, null);
    }
    for (const invalid of [null, undefined, true, {}, " ", "NaN", "Infinity"]) assert.equal(validMarketPrice(invalid), null);
});

test("partial quote coverage is explicitly incomplete; empty portfolios really are zero", () => {
    const data = buildAIContext([trade, { ...trade, id: "other", symbolName: "MISSING" }], { LONG: 180 }, []);
    assert.equal(data.portfolioSummary.totalOpenPositions, 2);
    assert.equal(data.portfolioSummary.unpricedPositions, 1);
    assert.equal(data.portfolioSummary.totalPositionValue, null);
    assert.equal(data.portfolioSummary.totalUnrealizedPnL, null);
    assert.equal(data.openPositions[0].positionValue, 2700);
    assert.deepEqual(buildAIContext([], {}, []).portfolioSummary, {
        totalOpenPositions: 0, unpricedPositions: 0, totalPositionValue: 0, totalUnrealizedPnL: 0, totalUnrealizedPnLPercent: 0,
    });
});

test("final close uses individual exits once; adds and unknown exits are excluded", () => {
    const closed = { ...trade, closeDate: "2026-01-05", result: "900", isActiveTrade: false,
        closeEvents: [...trade.closeEvents!,
            { id: "unknown", date: "2026-01-04", time: "11:00", quantityChange: -1 },
            { id: "zero", date: "2026-01-04", time: "12:00", quantityChange: -1, result: 0 },
            { id: "close", date: "2026-01-05", time: "16:00", quantityChange: -13, result: 750 },
        ],
    };
    const data = buildAIContext([closed], {}, []);
    assert.equal(data.openPositions.length, 0);
    assert.deepEqual(data.closedTrades.map((row) => row.result), ["150", "0", "750"]);
    assert.equal(data.closedTrades.reduce((sum, row) => sum + Number(row.result), 0), 900);
    const legacy = buildAIContext([{ ...closed, closeEvents: [], result: "0" }], {}, []);
    assert.equal(legacy.closedTrades.length, 1);
    assert.equal(legacy.closedTrades[0].result, "0");
    assert.equal(buildAIContext([{ ...closed, closeEvents: [], result: undefined }], {}, []).closedTrades.length, 0);
});

test("report JSON roundtrip preserves a detached strategy, trade and price snapshot", () => {
    const originalTrade = structuredClone(trade);
    const originalStrategy = structuredClone(strategy);
    const context = buildAIContext([originalTrade], { LONG: 180 }, [originalStrategy], snapshotTime);
    const report: ReportType = { moneyManagement: [], instruments: [], timeManagement: null, aiContext: context };
    originalTrade.quantity = "999";
    originalStrategy.openPositionRules[0].rule = "Changed later";
    const restored = JSON.parse(JSON.stringify(report));
    assert.deepEqual(getReportContext(restored), context);
    assert.equal(context.trades[0].quantity, "15");
    assert.equal(context.strategies[0].openPositionRules[0].rule, "Wait for signal");
});

test("legacy snapshots preserve empty positions and never invent current account data", () => {
    const context = getReportContext({ moneyManagement: [], instruments: [], timeManagement: null, openPositions: [], portfolioSummary: null });
    assert.deepEqual(context.openPositions, []);
    assert.deepEqual(context.trades, []);
    assert.deepEqual(context.strategies, []);
    assert.deepEqual(context.closedTrades, []);
});

test("local instrument analysis uses realized events, excluding floating results", () => {
    const report = getAIReport([{ ...trade, result: "99999" }]);
    assert(report.instruments.some((line) => line.includes("**LONG**: +$150.00 across 1 exit")));
    assert(report.instruments.includes("No net-losing closed instruments recorded yet."));
    const onlyOpen = getAIReport([{ ...trade, closeEvents: [], result: "99999" }]);
    assert(onlyOpen.instruments.includes("No profitable closed instruments recorded yet."));
    assert(onlyOpen.instruments.includes("No net-losing closed instruments recorded yet."));
    const mixed = getAIReport([{ ...trade, closeEvents: [...trade.closeEvents!,
        { id: "loss", date: "2026-01-04", time: "12:00", quantityChange: -1, result: -200 },
    ] }]);
    assert(mixed.instruments.some((line) => line.includes("$50.00")), "net loss uses exits once rather than parent P/L");
});

test("analyticsSummary precomputes exact overall, symbol, strategy adherence, and 3-hour windows", () => {
    const data = buildAIContext([trade], { LONG: 180 }, [strategy], snapshotTime);
    assert.ok(data.analyticsSummary);
    assert.equal(data.analyticsSummary.overall.totalExitEvents, 1);
    assert.equal(data.analyticsSummary.overall.totalCampaigns, 1);
    assert.equal(data.analyticsSummary.overall.totalRealizedPnL, 150);
    assert.equal(data.analyticsSummary.byDirection.buy.winRate, 100);
    assert.deepEqual(data.analyticsSummary.bySymbol.topWinners[0], {
        symbolName: "LONG",
        exitCount: 1,
        winRate: 100,
        totalPnL: 150,
    });
    assert.deepEqual(data.analyticsSummary.byStrategy[0], {
        strategyId: "s1",
        strategyName: "Signal",
        linkedTrades: 1,
        exitCount: 1,
        winRate: 100,
        totalPnL: 150,
        avgRuleAdherencePercent: 100,
    });
    assert.equal(data.analyticsSummary.byTimeWindow[0].window, "09:00-11:59");
});
