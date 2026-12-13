import assert from "node:assert/strict";
import { test } from "node:test";
import { clusterTransactionsIntoCampaigns } from "./campaignEngine";
import type { SanitizedTransaction } from "./sanitizer";
import { getTradeSummary } from "@/features/calendar/getTradeSummary";

function tx(id: string, positionType: "buy" | "sell", quantity: number, price: number): SanitizedTransaction {
    return { id, symbol: "TEST", positionType, quantity, price, fee: 0, date: `2026-01-0${id}`, time: "10:00:00" };
}

for (const direction of ["buy", "sell"] as const) {
    test(`open ${direction} campaign preserves partial exits, additions and realized P/L`, () => {
        const opposite = direction === "buy" ? "sell" : "buy";
        const [trade] = clusterTransactionsIntoCampaigns([
            tx("1", direction, 10, 100),
            tx("2", opposite, 4, 120),
            tx("3", direction, 6, 140),
            tx("4", opposite, 2, 150),
        ]);
        assert.equal(trade.isActiveTrade, true);
        assert.equal(trade.quantity, "10");
        assert.equal(trade.entryPrice, "120.0000");
        assert.equal(trade.closeDate, undefined);
        assert.equal(trade.result, undefined, "open trades keep realized results in events");
        assert.deepEqual(trade.openOtherDetails, { initialQty: "10", initialEntryPrice: "100" });
        assert.deepEqual(trade.closeEvents?.map(event => [event.quantityChange, event.eventType, event.result]), [
            [-4, "reduce", direction === "buy" ? 80 : -80],
            [6, "add", 0],
            [-2, "reduce", direction === "buy" ? 60 : -60],
        ]);
        const replayedQuantity = Number(trade.openOtherDetails?.initialQty) +
            trade.closeEvents!.reduce((qty, event) => qty + event.quantityChange!, 0);
        assert.equal(replayedQuantity, Number(trade.quantity));
        assert.equal(getTradeSummary("total", [trade]).total, direction === "buy" ? 140 : -140);
    });
}

test("a reversal closes one campaign and preserves the new campaign's partial exit", () => {
    const [closed, open] = clusterTransactionsIntoCampaigns([
        tx("1", "buy", 10, 100),
        tx("2", "buy", 5, 130),
        tx("3", "sell", 20, 120),
        tx("4", "buy", 2, 110),
    ]);
    assert.equal(closed.isActiveTrade, false);
    assert.equal(closed.result, "150");
    assert.deepEqual(closed.closeEvents?.map(event => event.eventType), ["add", "close"]);
    assert.equal(open.positionType, "sell");
    assert.equal(open.isActiveTrade, true);
    assert.equal(open.quantity, "3");
    assert.equal(open.closeEvents?.[0].result, 20);
    assert.equal(open.closeEvents?.[0].eventType, "reduce");
});
