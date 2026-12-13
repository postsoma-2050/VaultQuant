import { Trades } from "@/types";
import { AnalyticsRange, getAnalyticsCloses, parseStatisticsDate } from "./getDataForSummary";

export function helperFunctionSP500vsYourReturns(
    trades: Trades[],
    capital: string | undefined,
    range?: AnalyticsRange
): [number[], string[], number[]] {
    if (trades.length === 0 || capital === undefined) {
        return [[], [], []];
    }
    const initialCapital = parseFloat(capital) || 0;

    // Use the same event timestamps and range as the Summary series.
    interface RealisedEvent {
        closeDt: Date;
        result: number;
    }

    const realisedEvents: RealisedEvent[] = getAnalyticsCloses(trades, range).map(close => ({
        closeDt: parseStatisticsDate(close.date, close.time),
        result: close.result,
    }));

    if (realisedEvents.length === 0) {
        return [[], [], []];
    }

    const earliestCloseDate = realisedEvents.reduce(
        (earliest, ev) => (ev.closeDt < earliest ? ev.closeDt : earliest),
        realisedEvents[0].closeDt
    );

    const start = range?.start ?? earliestCloseDate;
    const end = range?.end ?? new Date();
    const totalRangeMs = end.getTime() - start.getTime();
    if (totalRangeMs < 0) return [[], [], []];

    const boundaries: Date[] = [];
    for (let i = 1; i <= 6; i++) {
        boundaries.push(
            new Date(start.getTime() + (totalRangeMs * i) / 6)
        );
    }

    const capitalChanges: number[] = [];
    const dateLabels: string[] = [];
    const sp500Alternative: number[] = [];

    const totalMonths =
        (end.getFullYear() - start.getFullYear()) * 12 +
        end.getMonth() - start.getMonth();

    boundaries.forEach((boundaryDate, i) => {
        let cumulativePnL = 0;
        realisedEvents.forEach((ev) => {
            if (ev.closeDt <= boundaryDate) {
                cumulativePnL += ev.result;
            }
        });

        capitalChanges.push(initialCapital + cumulativePnL);

        if (totalMonths < 6) {
            dateLabels.push(i.toString());
        } else {
            dateLabels.push(
                boundaryDate.toLocaleDateString("en-US", {
                    year: "numeric",
                    month: "2-digit",
                })
            );
        }

        const msDiff = boundaryDate.getTime() - start.getTime();
        const yearsDiff = msDiff / (365.25 * 24 * 3600 * 1000);
        sp500Alternative.push(
            Math.floor(initialCapital * Math.pow(1 + 0.1, yearsDiff))
        );
    });

    return [capitalChanges, dateLabels, sp500Alternative];
}
