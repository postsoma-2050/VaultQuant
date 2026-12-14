export type USMarketEventStatus = "closed" | "early-close" | "federal-open";

export interface USMarketEvent {
    dateKey: string; // DD-MM-YYYY
    isoDate: string; // YYYY-MM-DD
    name: string;
    shortLabel: string;
    status: USMarketEventStatus;
    closeTimeET?: string;
    detail: string;
}

const pad2 = (n: number): string => String(n).padStart(2, "0");

const formatDateKey = (date: Date): string =>
    `${pad2(date.getDate())}-${pad2(date.getMonth() + 1)}-${date.getFullYear()}`;

const formatIsoDate = (date: Date): string =>
    `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;

/** Returns the Nth occurrence (1-indexed) of weekday (0=Sun..6=Sat) in monthIndex (0..11). */
function getNthWeekdayOfMonth(
    year: number,
    monthIndex: number,
    weekday: number,
    nth: number
): Date {
    const first = new Date(year, monthIndex, 1);
    const offset = (weekday - first.getDay() + 7) % 7;
    const day = 1 + offset + (nth - 1) * 7;
    return new Date(year, monthIndex, day);
}

/** Returns the last occurrence of weekday (0=Sun..6=Sat) in monthIndex (0..11). */
function getLastWeekdayOfMonth(
    year: number,
    monthIndex: number,
    weekday: number
): Date {
    const last = new Date(year, monthIndex + 1, 0);
    const offset = (last.getDay() - weekday + 7) % 7;
    return new Date(year, monthIndex, last.getDate() - offset);
}

/** Meeus/Jones/Butcher Gregorian Easter Sunday calculation. */
function getEasterSunday(year: number): Date {
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31); // 3=March, 4=April
    const day = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(year, month - 1, day);
}

/** Standard US observed date: Sat -> Fri, Sun -> Mon. */
function getObservedFixedHoliday(
    year: number,
    monthIndex: number,
    day: number
): { date: Date; isObserved: boolean } {
    const raw = new Date(year, monthIndex, day);
    const dow = raw.getDay();
    if (dow === 6) {
        return { date: new Date(year, monthIndex, day - 1), isObserved: true };
    }
    if (dow === 0) {
        return { date: new Date(year, monthIndex, day + 1), isObserved: true };
    }
    return { date: raw, isObserved: false };
}

const UNSCHEDULED_NYSE_CLOSURES: Record<
    string,
    { name: string; shortLabel: string; detail: string }
> = {
    "2018-12-05": {
        name: "National Day of Mourning (George H.W. Bush)",
        shortLabel: "Day of Mourning",
        detail: "NYSE & NASDAQ closed",
    },
    "2025-01-09": {
        name: "National Day of Mourning (Jimmy Carter)",
        shortLabel: "Day of Mourning",
        detail: "NYSE & NASDAQ closed",
    },
};

function addEvent(
    map: Record<string, USMarketEvent>,
    date: Date,
    event: Omit<USMarketEvent, "dateKey" | "isoDate">
) {
    const dateKey = formatDateKey(date);
    const isoDate = formatIsoDate(date);
    map[dateKey] = {
        dateKey,
        isoDate,
        ...event,
    };
}

/**
 * Computes NYSE/NASDAQ market closures, 1:00 PM ET scheduled early closes,
 * and US federal/bond-market holidays for the given calendar year.
 */
export function getUSMarketEventsForYear(
    year: number
): Record<string, USMarketEvent> {
    const events: Record<string, USMarketEvent> = {};

    // 1. New Year's Day (NYSE Rule 7.2: if Jan 1 is Sun -> Mon Jan 2; if Sat -> prior Dec 31 stays open)
    const jan1 = new Date(year, 0, 1);
    const jan1Dow = jan1.getDay();
    if (jan1Dow >= 1 && jan1Dow <= 5) {
        addEvent(events, jan1, {
            name: "New Year's Day",
            shortLabel: "New Year's",
            status: "closed",
            detail: "NYSE & NASDAQ closed",
        });
    } else if (jan1Dow === 0) {
        addEvent(events, new Date(year, 0, 2), {
            name: "New Year's Day (Observed)",
            shortLabel: "New Year's",
            status: "closed",
            detail: "NYSE & NASDAQ closed",
        });
    }

    // 2. Martin Luther King, Jr. Day (3rd Monday in January)
    addEvent(events, getNthWeekdayOfMonth(year, 0, 1, 3), {
        name: "Martin Luther King, Jr. Day",
        shortLabel: "MLK Day",
        status: "closed",
        detail: "NYSE & NASDAQ closed",
    });

    // 3. Washington's Birthday / Presidents' Day (3rd Monday in February)
    addEvent(events, getNthWeekdayOfMonth(year, 1, 1, 3), {
        name: "Presidents' Day",
        shortLabel: "Presidents' Day",
        status: "closed",
        detail: "NYSE & NASDAQ closed",
    });

    // 4. Good Friday (Friday before Easter Sunday)
    const easter = getEasterSunday(year);
    const goodFriday = new Date(
        easter.getFullYear(),
        easter.getMonth(),
        easter.getDate() - 2
    );
    addEvent(events, goodFriday, {
        name: "Good Friday",
        shortLabel: "Good Friday",
        status: "closed",
        detail: "NYSE & NASDAQ closed",
    });

    // 5. Memorial Day (Last Monday in May)
    addEvent(events, getLastWeekdayOfMonth(year, 4, 1), {
        name: "Memorial Day",
        shortLabel: "Memorial Day",
        status: "closed",
        detail: "NYSE & NASDAQ closed",
    });

    // 6. Juneteenth National Independence Day (observed by NYSE starting 2022)
    if (year >= 2022) {
        const juneteenth = getObservedFixedHoliday(year, 5, 19);
        addEvent(events, juneteenth.date, {
            name: juneteenth.isObserved
                ? "Juneteenth (Observed)"
                : "Juneteenth National Independence Day",
            shortLabel: "Juneteenth",
            status: "closed",
            detail: "NYSE & NASDAQ closed",
        });
    }

    // 7. Independence Day & scheduled July 3 early close (only when July 4 is Tue-Fri)
    const july4Raw = new Date(year, 6, 4);
    const july4Dow = july4Raw.getDay();
    const july4 = getObservedFixedHoliday(year, 6, 4);
    if (july4Dow >= 2 && july4Dow <= 5) {
        addEvent(events, new Date(year, 6, 3), {
            name: "Day Before Independence Day",
            shortLabel: "July 3",
            status: "early-close",
            closeTimeET: "1:00 PM ET",
            detail: "NYSE & NASDAQ close early at 1:00 PM ET",
        });
    }
    addEvent(events, july4.date, {
        name: july4.isObserved
            ? "Independence Day (Observed)"
            : "Independence Day",
        shortLabel: "Independence Day",
        status: "closed",
        detail: "NYSE & NASDAQ closed",
    });

    // 8. Labor Day (1st Monday in September)
    addEvent(events, getNthWeekdayOfMonth(year, 8, 1, 1), {
        name: "Labor Day",
        shortLabel: "Labor Day",
        status: "closed",
        detail: "NYSE & NASDAQ closed",
    });

    // 9. Columbus Day (2nd Monday in October - US federal & bond market closed, equities open)
    addEvent(events, getNthWeekdayOfMonth(year, 9, 1, 2), {
        name: "Columbus Day",
        shortLabel: "Columbus Day",
        status: "federal-open",
        detail: "US federal & bond holiday · equities open",
    });

    // 10. Veterans Day (Nov 11 - US federal & bond market closed, equities open)
    const veterans = getObservedFixedHoliday(year, 10, 11);
    addEvent(events, veterans.date, {
        name: veterans.isObserved ? "Veterans Day (Observed)" : "Veterans Day",
        shortLabel: "Veterans Day",
        status: "federal-open",
        detail: "US federal & bond holiday · equities open",
    });

    // 11. Thanksgiving Day (4th Thursday in November) & Black Friday early close
    const thanksgiving = getNthWeekdayOfMonth(year, 10, 4, 4);
    addEvent(events, thanksgiving, {
        name: "Thanksgiving Day",
        shortLabel: "Thanksgiving",
        status: "closed",
        detail: "NYSE & NASDAQ closed",
    });
    const blackFriday = new Date(
        thanksgiving.getFullYear(),
        thanksgiving.getMonth(),
        thanksgiving.getDate() + 1
    );
    addEvent(events, blackFriday, {
        name: "Day After Thanksgiving (Black Friday)",
        shortLabel: "Black Friday",
        status: "early-close",
        closeTimeET: "1:00 PM ET",
        detail: "NYSE & NASDAQ close early at 1:00 PM ET",
    });

    // 12. Christmas Day & Christmas Eve early close (only when Dec 25 is Tue-Fri)
    const christmasRaw = new Date(year, 11, 25);
    const christmasDow = christmasRaw.getDay();
    const christmas = getObservedFixedHoliday(year, 11, 25);
    if (christmasDow >= 2 && christmasDow <= 5) {
        addEvent(events, new Date(year, 11, 24), {
            name: "Christmas Eve",
            shortLabel: "Christmas Eve",
            status: "early-close",
            closeTimeET: "1:00 PM ET",
            detail: "NYSE & NASDAQ close early at 1:00 PM ET",
        });
    }
    addEvent(events, christmas.date, {
        name: christmas.isObserved
            ? "Christmas Day (Observed)"
            : "Christmas Day",
        shortLabel: "Christmas",
        status: "closed",
        detail: "NYSE & NASDAQ closed",
    });

    // 13. Known unscheduled NYSE closures in this year
    for (const [iso, closure] of Object.entries(UNSCHEDULED_NYSE_CLOSURES)) {
        const [yStr, mStr, dStr] = iso.split("-");
        if (Number(yStr) === year) {
            addEvent(events, new Date(year, Number(mStr) - 1, Number(dStr)), {
                ...closure,
                status: "closed",
            });
        }
    }

    return events;
}

/** Merges US market events across multiple years (useful for month grids spanning year boundaries). */
export function getUSMarketEventsForYears(
    years: number[]
): Record<string, USMarketEvent> {
    const merged: Record<string, USMarketEvent> = {};
    for (const year of new Set(years)) {
        Object.assign(merged, getUSMarketEventsForYear(year));
    }
    return merged;
}
