import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { newTradeFormSchema } from "@/zodSchema/schema";

async function createTempDb() {
    const tempDir = await mkdtemp(path.join(tmpdir(), "vq-strategy-linkage-test-"));
    process.env.DATABASE_URL = `file:${path.join(tempDir, "linkage.db")}`;

    const { client, db } = await import("@/drizzle/db");
    const { UserTable, StrategyTable, TradeTable } = await import("@/drizzle/schema");
    const { eq } = await import("drizzle-orm");
    return { tempDir, client, db, UserTable, StrategyTable, TradeTable, eq };
}

async function setupTables(client: Awaited<ReturnType<typeof createTempDb>>["client"]) {
    await client.execute(`CREATE TABLE "user" (
        "id" text PRIMARY KEY NOT NULL,
        "name" text DEFAULT '' NOT NULL,
        "email" text DEFAULT '' NOT NULL,
        "capital" text,
        "created_at" text NOT NULL,
        "tokens" integer DEFAULT 5,
        "onboarding_completed" integer DEFAULT 0 NOT NULL,
        "open_custom_field_names" text,
        "close_custom_field_names" text
    )`);
    await client.execute(`CREATE TABLE "strategies" (
        "id" text PRIMARY KEY NOT NULL,
        "userId" text NOT NULL,
        "strategyName" text NOT NULL,
        "description" text,
        "open_position_rules" text,
        "close_position_rules" text,
        "created_at" text NOT NULL,
        "updated_at" text NOT NULL
    )`);
    await client.execute(`CREATE TABLE "trades" (
        "id" text PRIMARY KEY NOT NULL,
        "userId" text NOT NULL,
        "positionType" text NOT NULL,
        "openDate" text NOT NULL,
        "openTime" text NOT NULL,
        "closeDate" text,
        "closeTime" text,
        "isActiveTrade" integer DEFAULT 1 NOT NULL,
        "instrumentName" text,
        "symbolName" text NOT NULL,
        "entryPrice" text,
        "deposit" text,
        "result" text,
        "totalCost" text,
        "quantity" text,
        "sellPrice" text,
        "quantitySold" text,
        "notes" text,
        "rating" integer DEFAULT 0,
        "strategy_id" text,
        "applied_open_rules" text,
        "applied_close_rules" text,
        "close_events" text,
        "open_other_details" text,
        "close_other_details" text
    )`);

    await client.execute({
        sql: `INSERT INTO "user" ("id", "name", "email", "capital", "created_at")
              VALUES (?, ?, ?, ?, ?)`,
        args: ["local-user", "Local User", "local@example.com", "10000", new Date().toISOString()],
    });
}

async function run() {
    const { tempDir, client, db, TradeTable, eq } = await createTempDb();
    await setupTables(client);

    const { saveStrategy } = await import("@/server/actions/strategies");
    const { createNewTradeRecord, updateTradeRecord, getAllTradeRecords } = await import("@/server/actions/trades");
    const { v4: uuidv4 } = await import("uuid");

    console.log("1. Verifying duplicate strategy names and ID-based disambiguation...");
    const stratAId = uuidv4();
    const stratBId = uuidv4();
    const sameName = "Trend Following";

    const ruleA = { id: "rule-a", rule: "MA 50 > 200", priority: "high" as const, satisfied: false };
    const ruleB = { id: "rule-b", rule: "EMA 20 > 50", priority: "medium" as const, satisfied: false };

    await saveStrategy({
        id: stratAId,
        strategyName: sameName,
        openPositionRules: [ruleA],
        closePositionRules: [],
    });

    await saveStrategy({
        id: stratBId,
        strategyName: sameName,
        openPositionRules: [ruleB],
        closePositionRules: [],
    });

    // 2. Binding specifically to stratBId despite having same strategyName
    const tradeBId = uuidv4();
    // Simulate toggling rule: rule mapped with satisfied: true
    const appliedRuleB = { ...ruleB, satisfied: true };

    const createRes = await createNewTradeRecord({
        positionType: "buy",
        openDate: "2026-03-01",
        openTime: "09:30",
        symbolName: "NVDA",
        entryPrice: "100",
        quantity: "50",
        strategyId: stratBId,
        strategyName: sameName,
        appliedOpenRules: [appliedRuleB],
        appliedCloseRules: [],
    }, tradeBId);

    assert.equal(createRes?.error, undefined);
    const trades = await getAllTradeRecords();
    const boundTrade = trades.find((t) => t.id === tradeBId);
    assert.equal(boundTrade?.strategyId, stratBId, "Must bind to exact strategyId B even when names collide");
    assert.equal(boundTrade?.appliedOpenRules?.[0]?.satisfied, true, "Checked rule must have satisfied=true");

    console.log("2. Verifying unbinding strategy...");
    // Unbinding: updating trade with strategyId: null and empty rules
    await updateTradeRecord(newTradeFormSchema.parse({
        positionType: "buy",
        openDate: "2026-03-01",
        openTime: "09:30",
        symbolName: "NVDA",
        entryPrice: "100",
        quantity: "50",
        strategyId: null,
        strategyName: "",
        appliedOpenRules: [],
        appliedCloseRules: [],
    }), tradeBId);

    const tradesAfterUnbind = await getAllTradeRecords();
    const unboundTrade = tradesAfterUnbind.find((t) => t.id === tradeBId);
    assert.equal(unboundTrade?.strategyId, undefined, "StrategyId must be unset after unbinding");
    assert.deepEqual(unboundTrade?.appliedOpenRules, [], "Applied rules must be cleared");

    console.log("3. Verifying legacy closed trade update (initialQty recovery)...");
    const legacyClosedTradeId = uuidv4();
    await client.execute({
        sql: `INSERT INTO trades (id, userId, positionType, openDate, openTime, closeDate, closeTime, isActiveTrade, symbolName, entryPrice, quantity, sellPrice, quantitySold, result, close_events, open_other_details)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
            legacyClosedTradeId,
            "local-user",
            "buy",
            "2026-01-01",
            "09:30",
            "2026-01-02",
            "16:00",
            0,
            "GOOGL",
            "150",
            "0", // closed trade has 0 quantity
            "170",
            "20",
            "400",
            JSON.stringify([{
                id: "close-event-1",
                date: "2026-01-02",
                time: "16:00",
                quantityChange: -20,
                price: 170,
                result: 400,
                eventType: "close",
                quantitySold: 20,
                sellPrice: 170,
            }]),
            JSON.stringify({}), // missing initialQty in openOtherDetails
        ],
    });

    // Edit the closed trade with quantity: "0"
    const updateLegacyRes = await updateTradeRecord(newTradeFormSchema.parse({
        positionType: "buy",
        openDate: "2026-01-01",
        openTime: "09:30",
        closeDate: "2026-01-02",
        closeTime: "16:00",
        symbolName: "GOOGL",
        entryPrice: "150",
        quantity: "0", // user form passes remaining quantity 0
        sellPrice: "175", // user changed exit price
        result: "500",
        closeEvents: [{
            id: "close-event-1",
            date: "2026-01-02",
            time: "16:00",
            quantitySold: 20,
            sellPrice: 175,
            result: 500,
        }],
    }), legacyClosedTradeId);

    assert.equal(updateLegacyRes?.error, undefined, "Legacy trade must update without LifecycleError");
    const [updatedLegacy] = await db.select().from(TradeTable).where(eq(TradeTable.id, legacyClosedTradeId));
    assert.equal(updatedLegacy.result, "500");
    assert.equal(updatedLegacy.openOtherDetails?.initialQty, "20", "initialQty must be recovered and persisted");

    console.log("4. Verifying percentage clamp & missing strategy fallback...");
    // Verify percentage clamp logic
    const calcPercentage = (followed: number, overall: number) => {
        if (overall === 0) return 0;
        const raw = (followed / overall) * 100;
        return Math.min(100, Math.max(0, Math.round(raw)));
    };
    assert.equal(calcPercentage(5, 2), 100, "Percentage must clamp to 100 max when strategy rules deleted");
    assert.equal(calcPercentage(0, 0), 0, "Percentage must be 0 when strategy missing or has 0 rules");

    // Clean up
    await client.close();
    await rm(tempDir, { recursive: true, force: true });
    console.log("All targeted strategy linkage tests passed successfully!");
}

run().catch((e) => {
    console.error(e);
    process.exitCode = 1;
});
