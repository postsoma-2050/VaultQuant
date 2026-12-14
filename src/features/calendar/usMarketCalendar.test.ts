import assert from "node:assert/strict";
import { test } from "node:test";
import {
    getUSMarketEventsForYear,
    getUSMarketEventsForYears,
} from "./usMarketCalendar";

test("2025 NYSE & US federal holiday schedule matches official calendar", () => {
    const events = getUSMarketEventsForYear(2025);

    assert.equal(events["01-01-2025"]?.status, "closed");
    assert.equal(events["09-01-2025"]?.status, "closed");
    assert.match(events["09-01-2025"]?.name ?? "", /Jimmy Carter/);
    assert.equal(events["20-01-2025"]?.status, "closed");
    assert.equal(events["17-02-2025"]?.status, "closed");
    assert.equal(events["18-04-2025"]?.status, "closed");
    assert.equal(events["18-04-2025"]?.shortLabel, "Good Friday");
    assert.equal(events["26-05-2025"]?.status, "closed");
    assert.equal(events["19-06-2025"]?.status, "closed");
    assert.equal(events["03-07-2025"]?.status, "early-close");
    assert.equal(events["04-07-2025"]?.status, "closed");
    assert.equal(events["01-09-2025"]?.status, "closed");
    assert.equal(events["27-11-2025"]?.status, "closed");
    assert.equal(events["28-11-2025"]?.status, "early-close");
    assert.equal(events["24-12-2025"]?.status, "early-close");
    assert.equal(events["25-12-2025"]?.status, "closed");
});

test("2026 NYSE, early close, and federal-open holiday schedule matches official calendar", () => {
    const events = getUSMarketEventsForYear(2026);

    assert.equal(events["01-01-2026"]?.status, "closed");
    assert.equal(events["19-01-2026"]?.status, "closed");
    assert.equal(events["16-02-2026"]?.status, "closed");
    assert.equal(events["03-04-2026"]?.status, "closed");
    assert.equal(events["03-04-2026"]?.shortLabel, "Good Friday");
    assert.equal(events["25-05-2026"]?.status, "closed");
    assert.equal(events["19-06-2026"]?.status, "closed");

    // July 4, 2026 is Saturday -> observed Friday July 3; July 2 is normal full trading day
    assert.equal(events["03-07-2026"]?.status, "closed");
    assert.equal(events["03-07-2026"]?.name, "Independence Day (Observed)");
    assert.equal(events["02-07-2026"], undefined);

    assert.equal(events["07-09-2026"]?.status, "closed");
    assert.equal(events["12-10-2026"]?.status, "federal-open");
    assert.equal(events["11-11-2026"]?.status, "federal-open");
    assert.equal(events["26-11-2026"]?.status, "closed");
    assert.equal(events["27-11-2026"]?.status, "early-close");
    assert.equal(events["24-12-2026"]?.status, "early-close");
    assert.equal(events["24-12-2026"]?.closeTimeET, "1:00 PM ET");
    assert.equal(events["25-12-2026"]?.status, "closed");
});

test("2027 NYSE observed closures and Rule 7.2 New Year boundary match official calendar", () => {
    const events = getUSMarketEventsForYear(2027);

    assert.equal(events["01-01-2027"]?.status, "closed");
    assert.equal(events["26-03-2027"]?.status, "closed");
    assert.equal(events["26-03-2027"]?.shortLabel, "Good Friday");
    assert.equal(events["18-06-2027"]?.status, "closed");
    assert.equal(events["18-06-2027"]?.name, "Juneteenth (Observed)");
    assert.equal(events["05-07-2027"]?.status, "closed");
    assert.equal(events["05-07-2027"]?.name, "Independence Day (Observed)");

    // Christmas 2027 is Saturday -> Friday Dec 24 is observed full closure (NOT early close)
    assert.equal(events["24-12-2027"]?.status, "closed");
    assert.equal(events["24-12-2027"]?.name, "Christmas Day (Observed)");

    // New Year's Day 2028 is Saturday -> NYSE stays open Dec 31, 2027
    assert.equal(events["31-12-2027"], undefined);

    const crossYear = getUSMarketEventsForYears([2026, 2027]);
    assert.equal(crossYear["25-12-2026"]?.status, "closed");
    assert.equal(crossYear["01-01-2027"]?.status, "closed");
});
