import assert from "node:assert/strict";

import { Trades } from "@/types";
import {
    getCalendarEventsForDay,
    getClosedTradesForDay,
    getOpenTradesForDay,
} from "./getClosedTradesForDay";
import { getTradeSummary } from "./getTradeSummary";
import { getTradeDetailsForEachDay } from "./getTradeDetailsForEachDay";
import tradeRecordsReducer, { setListOfTrades } from "@/redux/slices/tradeRecordsSlice";
import { parseRealizedResult } from "./realizedResult";

const legacyTrade: Trades = {
    id: "legacy-zero",
    notes: undefined,
    positionType: "buy",
    openDate: "2026-01-02",
    openTime: "09:30",
    closeDate: "2026-01-05",
    closeTime: "16:00",
    isActiveTrade: false,
    symbolName: "ZERO",
    entryPrice: "100",
    quantity: "1",
    sellPrice: "100",
    quantitySold: "1",
    result: "0",
    rating: 0,
};

const legacyLoss: Trades = {
    ...legacyTrade,
    id: "legacy-loss",
    symbolName: "LOSS",
    sellPrice: "90",
    result: "-10",
};

const partialTrade: Trades = {
    ...legacyTrade,
    id: "partial",
    symbolName: "PARTIAL",
    closeDate: "2026-01-20",
    isActiveTrade: true,
    closeEvents: [
        {
            id: "partial-close",
            date: "2026-01-05",
            time: "11:30",
            quantityChange: -2,
            price: 115,
            result: 30,
            eventType: "reduce",
        },
    ],
};

const zeroItems = getClosedTradesForDay([legacyTrade], "05-01-2026");
assert.equal(zeroItems.length, 1, "a real zero-result close remains visible");
assert.equal(zeroItems[0].result, 0);
assert.equal(zeroItems[0].eventType, "close");

const dayItems = getClosedTradesForDay(
    [legacyTrade, legacyLoss, partialTrade],
    "05-01-2026"
);
assert.deepEqual(
    dayItems.map((item) => item.id),
    ["partial-close", "close-legacy-zero", "close-legacy-loss"],
    "same-day events are sorted by local time"
);

const calendarItems = getCalendarEventsForDay(
    [legacyTrade, partialTrade],
    "05-01-2026"
);
assert.equal(calendarItems.length, 2);
assert.equal(calendarItems[0].tradeId, "partial");
assert.equal(calendarItems[0].quantity, 2);
assert.equal(calendarItems[0].price, 115);
assert.equal(calendarItems[0].result, 30);
assert.equal(calendarItems[1].tradeId, "legacy-zero");
assert.equal(calendarItems[1].originalTrade.id, "legacy-zero");

assert.equal(
    getClosedTradesForDay([legacyTrade], "06-01-2026").length,
    0,
    "date-only close does not shift across local timezone boundaries"
);

assert.equal(
    getOpenTradesForDay([legacyTrade], "02-01-2026").length,
    1,
    "a closed position still has an execution on its opening day"
);
for (const [groupBy, key] of [
    ["day", "05-01-2026"], ["month", "1-2026"],
    ["year", "2026"], ["total", "total"],
] as const) {
    assert.deepEqual(getTradeSummary(groupBy, [legacyTrade]), { [key]: 0 },
        "break-even closes create a summary key at every calendar scale");
}
assert.equal(getTradeDetailsForEachDay([legacyTrade])["05-01-2026"]?.result, 1,
    "a break-even close is included in the daily event count");

for (const result of [undefined, "", "  ", "invalid", "Infinity"]) {
    const unknown = { ...legacyTrade, result };
    assert.equal(getClosedTradesForDay([unknown], "05-01-2026").length, 0,
        "missing or invalid results must not be invented as break-even closes");
    assert.deepEqual(getTradeSummary("day", [unknown]), {});
    assert.deepEqual(getTradeDetailsForEachDay([unknown]), {});
}

const adjusted: Trades = {
    ...partialTrade,
    closeEvents: [
        { id: "add", date: "2026-01-04", time: "10:00", quantityChange: 1, result: 0, eventType: "add" },
        { id: "zero", date: "2026-01-05", time: "10:00", quantityChange: -1, result: 0, eventType: "reduce" },
        { id: "unknown", date: "2026-01-06", time: "10:00", quantityChange: -1, eventType: "reduce" },
    ],
};
assert.deepEqual(getTradeSummary("day", [adjusted]), { "05-01-2026": 0 },
    "scale-ins and unknown P&L do not create realized calendar summaries");
assert.deepEqual(Object.keys(getTradeDetailsForEachDay([adjusted])), ["05-01-2026"]);
assert.equal(getCalendarEventsForDay([adjusted], "04-01-2026")[0].result, undefined,
    "a scale-in displays its price rather than a fabricated zero P&L");

for (const result of [null, undefined, "", " ", NaN, Infinity, true]) {
    assert.equal(parseRealizedResult(result), undefined);
}
assert.equal(parseRealizedResult(0), 0);
assert.equal(parseRealizedResult("0"), 0);
const loaded = tradeRecordsReducer(undefined, setListOfTrades([{ ...legacyTrade, result: null }]));
assert.deepEqual(getTradeSummary("day", loaded.listOfTrades ?? []), {},
    "loading a null database result into Redux must not turn it into a recorded zero");

console.log("Calendar close-event assertions passed");
