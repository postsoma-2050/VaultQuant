import { useEffect, useMemo, useState } from "react";
import { getYear } from "@/features/calendar/getTime";
import { getUSMarketEventsForYear } from "@/features/calendar/usMarketCalendar";
import { setCalendarType, setMonthView } from "@/redux/slices/calendarSlice";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { getJournalDates } from "@/server/actions/journal";
import { isActiveOpenTrade } from "@/features/positions/aggregatePositions";
import dayjs from "dayjs";
import { TrendingDown, TrendingUp } from "lucide-react";

export default function YearView() {
    const currentYear =
        useAppSelector((state) => state.calendar.yearView) ?? dayjs().year();
    const showUSCalendar = useAppSelector((state) => state.calendar.showUSCalendar);
    const yearTradeSummary = useAppSelector(
        (state) => state.tradeRecords.yearViewSummary
    );
    const allTrades = useAppSelector((state) => state.tradeRecords.listOfTrades);
    const [journalDates, setJournalDates] = useState<Set<string>>(new Set());
    const dispatch = useAppDispatch();
    const yearData = getYear(currentYear);

    useEffect(() => {
        let active = true;
        getJournalDates()
            .then((dates) => {
                if (!active || !Array.isArray(dates)) return;
                setJournalDates(new Set(dates.map((d) => dayjs(d).format("DD-MM-YYYY"))));
            })
            .catch(() => {});
        return () => {
            active = false;
        };
    }, []);

    const openDayKeys = useMemo(() => {
        const keys = new Set<string>();
        for (const trade of allTrades ?? []) {
            if (isActiveOpenTrade(trade) && trade.openDate) {
                const parsed = dayjs(trade.openDate);
                if (parsed.isValid() && parsed.year() === currentYear) {
                    keys.add(parsed.format("DD-MM-YYYY"));
                }
            }
        }
        return keys;
    }, [allTrades, currentYear]);

    const usMarketEvents = useMemo(
        () => (showUSCalendar ? getUSMarketEventsForYear(currentYear) : {}),
        [currentYear, showUSCalendar]
    );
    const todayKey = dayjs().format("DD-MM-YYYY");

    const weekdayLabels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

    const handlePickMonth = ({ i }: { i: number }) => {
        dispatch(setCalendarType("Month"));
        dispatch(setMonthView({ month: i, year: currentYear }));
    };

    return (
        <div className="grid auto-rows-min grid-cols-1 gap-3 p-4 md:grid-cols-3 xl:grid-cols-4">
            {yearData.map((month, i) => {
                const monthName = dayjs(new Date(currentYear, i, 1)).format(
                    "MMMM"
                );
                const rawSum = yearTradeSummary[`${i + 1}-${currentYear}`];
                const currentMonthSum = rawSum ?? 0;
                const isMonthSummaryAvailable = rawSum !== undefined;
                const hasDirectionalPnL = isMonthSummaryAvailable && currentMonthSum !== 0;

                return (
                    <button
                        type="button"
                        key={i}
                        onClick={() => handlePickMonth({ i })}
                        aria-label={`Open ${monthName} ${currentYear}${isMonthSummaryAvailable ? `, realized P&L ${currentMonthSum === 0 ? "zero" : currentMonthSum > 0 ? "positive" : "negative"} ${Math.abs(currentMonthSum).toFixed(2)} dollars` : ""}`}
                        className={`flex w-full min-w-0 flex-col gap-2 rounded-lg p-3.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-500 focus-visible:ring-offset-2 ${
                            hasDirectionalPnL
                                ? currentMonthSum >= 0
                                    ? "border border-emerald-200/80 bg-emerald-50/70 hover:bg-emerald-100/80"
                                    : "border border-rose-200/80 bg-rose-50/70 hover:bg-rose-100/80"
                                : "border border-zinc-200 bg-white hover:border-zinc-300 hover:bg-zinc-50"
                        }`}>
                        <div className="mb-1 flex min-w-0 items-baseline justify-between gap-2 px-1">
                            <div className="truncate text-sm font-semibold text-zinc-900">
                                {monthName} {currentYear}
                            </div>
                            <div
                                className={`flex shrink-0 items-center gap-1.5 font-mono tabular-nums ${
                                    hasDirectionalPnL
                                        ? currentMonthSum >= 0
                                            ? "text-emerald-700 font-bold"
                                            : "text-rose-700 font-bold"
                                        : "text-zinc-500 font-medium"
                                }`}>
                                {hasDirectionalPnL && (
                                    currentMonthSum >= 0 ? (
                                        <TrendingUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                    ) : (
                                        <TrendingDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                    )
                                )}
                                <p className="font-mono text-xs font-semibold tabular-nums tracking-tight">
                                    {isMonthSummaryAvailable
                                        ? (currentMonthSum > 0 ? "+$" : currentMonthSum < 0 ? "-$" : "$") + Math.abs(currentMonthSum).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                                        : "$0.00"}
                                </p>
                            </div>
                        </div>

                        <div className="mb-1 grid grid-cols-7 border-b border-zinc-200 pb-1 text-center text-xs font-medium text-zinc-600">
                            {weekdayLabels.map((dow) => (
                                <div key={dow}>{dow}</div>
                            ))}
                        </div>
                        <div className="grid grid-cols-7 grid-rows-6 gap-y-0.5 min-h-[156px]">
                            {month.flatMap((week, weekIndex) =>
                                week.map((day, dayIndex) => {
                                    const dayKey = day ? day.format("DD-MM-YYYY") : null;
                                    const isToday = dayKey === todayKey;
                                    const rawUsEvent = dayKey ? usMarketEvents[dayKey] : undefined;
                                    const usEvent =
                                        rawUsEvent && rawUsEvent.status !== "federal-open"
                                            ? rawUsEvent
                                            : undefined;
                                    const hasOpen = dayKey ? openDayKeys.has(dayKey) : false;
                                    const hasJournal = dayKey ? journalDates.has(dayKey) : false;
                                    return (
                                        <div
                                            key={day ? day.format("YYYY-MM-DD") : `empty-${i}-${weekIndex}-${dayIndex}`}
                                            title={usEvent ? `${usEvent.name} — ${usEvent.detail}` : undefined}
                                            className={`relative mx-auto flex h-6 w-6 items-center justify-center font-mono text-xs tabular-nums ${
                                                isToday
                                                    ? "rounded-full bg-amber-700 font-bold text-white"
                                                    : usEvent?.status === "early-close"
                                                    ? "rounded bg-amber-100 font-semibold text-amber-900"
                                                    : usEvent?.status === "closed"
                                                    ? "rounded bg-zinc-200/80 font-semibold text-zinc-800"
                                                    : "text-zinc-700"
                                            }`}>
                                            {day ? day.date() : ""}
                                            {(hasOpen || hasJournal) && !isToday && (
                                                <span className="absolute bottom-0.5 flex items-center gap-0.5" aria-hidden="true">
                                                    {hasOpen && <span className="h-1 w-1 rounded-full bg-sky-600" />}
                                                    {hasJournal && <span className="h-1 w-1 rounded-full bg-amber-600" />}
                                                </span>
                                            )}
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </button>
                );
            })}
        </div>
    );
}
