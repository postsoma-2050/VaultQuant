"use client";

import { useMemo, useState, useEffect, useRef, useCallback } from "react";
import dayjs from "dayjs";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileText, Plus, ArrowLeft, ArrowUpRight, Landmark, Clock } from "lucide-react";

import { getMonth } from "@/features/calendar/getTime";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { setIsDialogOpen } from "@/redux/slices/calendarSlice";
import { TradeDialog } from "../trade-dialog";
import { Sheet, SheetContent, SheetTrigger, SheetTitle, SheetDescription } from "../ui/sheet";
import { TradeList } from "./TradeList";
import { Trades } from "@/types";
import { getClosedTradesForDay, getOpenTradesForDay } from "@/features/calendar/getClosedTradesForDay";
import { getJournalDates } from "@/server/actions/journal";
import { isActiveOpenTrade } from "@/features/positions/aggregatePositions";
import { getUSMarketEventsForYears, USMarketEvent } from "@/features/calendar/usMarketCalendar";

function MarketStatusNotice({ event }: { event: USMarketEvent }) {
    const isEarlyClose = event.status === "early-close";
    const isClosed = event.status === "closed";
    const Icon = isEarlyClose ? Clock : Landmark;

    return (
        <div
            className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium ${
                isEarlyClose
                    ? "border-amber-200 bg-amber-50/80 text-amber-900"
                    : isClosed
                    ? "border-zinc-200 bg-zinc-100/80 text-zinc-800"
                    : "border-zinc-200 bg-zinc-50 text-zinc-700"
            }`}
        >
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="min-w-0">
                <span className="font-semibold">{event.name}</span>
                <span className="text-zinc-600"> — {event.detail}</span>
            </span>
        </div>
    );
}

interface DayTradeDrawerProps {
    day: dayjs.Dayjs;
    dayKey: string;
    allTrades: Trades[];
    netPnL: number | undefined;
    openTradesCount: number;
    hasJournalEntry: boolean;
    usEvent?: USMarketEvent;
    onClose: () => void;
}

function DayTradeDrawer({
    day,
    dayKey,
    allTrades,
    netPnL,
    openTradesCount,
    hasJournalEntry,
    usEvent,
    onClose,
}: DayTradeDrawerProps) {
    const [viewMode, setViewMode] = useState<"review" | "add-trade" | "edit-trade">("review");
    const [selectedTrade, setSelectedTrade] = useState<Trades | null>(null);

    const closedTrades = useMemo(
        () => getClosedTradesForDay(allTrades, dayKey),
        [allTrades, dayKey]
    );
    const openTrades = useMemo(
        () => getOpenTradesForDay(allTrades, dayKey),
        [allTrades, dayKey]
    );
    const openListTitle = openTrades.every((item) => isActiveOpenTrade(item.originalTrade))
        ? "Opened positions"
        : "Day entries & opened positions";

    if (viewMode === "add-trade" || (viewMode === "edit-trade" && selectedTrade)) {
        const isEditing = viewMode === "edit-trade" && Boolean(selectedTrade);
        return (
            <div className="flex flex-col h-full">
                <div className="flex items-center gap-2 p-4 pr-10 border-b border-zinc-200 bg-zinc-50">
                    <button
                        type="button"
                        onClick={() => {
                            setSelectedTrade(null);
                            setViewMode("review");
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-700 hover:text-zinc-900 px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 transition-colors"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                        Back to day review
                    </button>
                    <span aria-hidden="true" className="text-xs text-zinc-500">|</span>
                    <span className="text-xs font-medium text-zinc-700">
                        {day.format("MMMM D, YYYY")}
                    </span>
                </div>
                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4">
                    <TradeDialog
                        editMode={isEditing}
                        existingTrade={isEditing ? selectedTrade! : undefined}
                        day={day}
                        onRequestClose={onClose}
                    />
                </div>
            </div>
        );
    }

    return (
        <div className="flex flex-col h-full divide-y divide-zinc-200 overflow-y-auto overscroll-contain">
            {/* Header */}
            <div className="p-5 bg-white space-y-3">
                <div className="flex items-start justify-between gap-3 pr-8">
                    <div>
                        <SheetTitle className="text-base font-bold text-zinc-900 text-balance">
                            {day.format("dddd, MMMM D, YYYY")}
                        </SheetTitle>
                        <SheetDescription className="text-xs text-zinc-500 mt-0.5">
                            Daily trading execution &amp; position review
                        </SheetDescription>
                    </div>
                    <button
                        type="button"
                        onClick={() => setViewMode("add-trade")}
                        className="shrink-0 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3 py-1.5 rounded-lg transition-colors"
                    >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        Add trade
                    </button>
                </div>

                {/* Day Summary KPI Cards */}
                {usEvent && <MarketStatusNotice event={usEvent} />}
                <div className="grid grid-cols-3 gap-2.5 pt-1">
                    <div className="p-3 rounded-lg border border-zinc-200 bg-zinc-50/70">
                        <span className="text-xs font-medium text-zinc-500 block">
                            Realized P&amp;L
                        </span>
                        <p
                            className={`text-base font-bold font-mono tabular-nums mt-0.5 ${
                                netPnL !== undefined && netPnL > 0
                                    ? "text-emerald-700"
                                    : netPnL !== undefined && netPnL < 0
                                    ? "text-rose-700"
                                    : "text-zinc-700"
                            }`}
                        >
                            {netPnL !== undefined
                                ? (netPnL > 0 ? "+$" : netPnL < 0 ? "-$" : "$") +
                                  Math.abs(netPnL).toLocaleString("en-US", {
                                      minimumFractionDigits: 2,
                                      maximumFractionDigits: 2,
                                  })
                                : "$0.00"}
                        </p>
                    </div>

                    <div className="p-3 rounded-lg border border-zinc-200 bg-zinc-50/70">
                        <span className="text-xs font-medium text-zinc-500 block">
                            Events
                        </span>
                        <p className="text-base font-bold font-mono text-zinc-800 tabular-nums mt-0.5">
                            {closedTrades.length}
                        </p>
                    </div>

                    <div className="p-3 rounded-lg border border-zinc-200 bg-zinc-50/70">
                        <span className="text-xs font-medium text-zinc-500 block">
                            Open lots
                        </span>
                        <p className="text-base font-bold font-mono text-zinc-800 tabular-nums mt-0.5">
                            {openTradesCount}
                        </p>
                    </div>
                </div>

                {/* Journal Quick Link */}
                <div className="pt-1">
                    <Link
                        href={`/private/journal/${day.format("YYYY/MM/DD")}`}
                        onClick={onClose}
                        className="flex items-center justify-between p-2.5 rounded-lg border border-amber-200/80 bg-amber-50/60 hover:bg-amber-100/80 text-amber-900 transition-colors text-xs font-medium group"
                    >
                        <div className="flex items-center gap-2">
                            <FileText className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
                            <span>
                                {hasJournalEntry
                                    ? "Review journal for this day"
                                    : "Write journal for this day"}
                            </span>
                        </div>
                        <ArrowUpRight className="w-3.5 h-3.5 text-amber-700 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" aria-hidden="true" />
                    </Link>
                </div>
            </div>

            {/* Trades Lists */}
            <div className="p-5 space-y-4 bg-zinc-50/50 flex-1">
                {closedTrades.length > 0 && (
                    <TradeList
                        displayItems={closedTrades}
                        title="Closed trades & adjustments"
                        type="closed"
                        onSelectTrade={(trade) => {
                            setSelectedTrade(trade);
                            setViewMode("edit-trade");
                        }}
                    />
                )}

                {openTrades.length > 0 && (
                    <TradeList
                        displayItems={openTrades}
                        title={openListTitle}
                        type="open"
                        onSelectTrade={(trade) => {
                            setSelectedTrade(trade);
                            setViewMode("edit-trade");
                        }}
                    />
                )}

                {closedTrades.length === 0 && openTrades.length === 0 && (
                    <div className="p-8 text-center border border-dashed border-zinc-200 rounded-lg bg-white">
                        <p className="text-xs text-zinc-500 font-medium">
                            No recorded executions on this date.
                        </p>
                    </div>
                )}
            </div>
        </div>
    );
}

export default function MonthView() {
    const { month, year } = useAppSelector((state) => state.calendar.monthView);
    const showUSCalendar = useAppSelector((state) => state.calendar.showUSCalendar);
    const trades = useAppSelector(
        (state) => state.tradeRecords.monthViewSummary
    );
    const isDialogOpen = useAppSelector((state) => state.calendar.isDialogOpen);

    const tradeDetailsForEachDay = useAppSelector(
        (state) => state.tradeRecords.tradeDetailsForEachDay
    );
    const rawAllTrades = useAppSelector((state) => state.tradeRecords.listOfTrades);
    const allTrades = useMemo(() => rawAllTrades ?? [], [rawAllTrades]);

    const [journalDates, setJournalDates] = useState<Set<string>>(new Set());

    useEffect(() => {
        const fetchJournalDates = async () => {
            const dates = await getJournalDates();
            if (!dates || !Array.isArray(dates)) {
                setJournalDates(new Set());
                return;
            }
            const formattedDates = new Set(
                dates.map((date) => dayjs(date).format("DD-MM-YYYY"))
            );
            setJournalDates(formattedDates);
        };
        fetchJournalDates();
    }, []);

    const currentMonth = useMemo(() => getMonth(month, year), [month, year]);
    const usMarketEvents = useMemo(() => {
        if (!showUSCalendar) return {};
        const yearsInGrid: number[] = [];
        for (const week of currentMonth) {
            for (const day of week) {
                yearsInGrid.push(day.year());
            }
        }
        return getUSMarketEventsForYears(yearsInGrid);
    }, [currentMonth, showUSCalendar]);
    const dayExecutionCounts = useMemo(() => {
        const counts: Record<string, { closed: number; open: number }> = {};
        for (const week of currentMonth) {
            for (const day of week) {
                const key = day.format("DD-MM-YYYY");
                counts[key] = {
                    closed: getClosedTradesForDay(allTrades, key).length,
                    open: getOpenTradesForDay(allTrades, key).length,
                };
            }
        }
        return counts;
    }, [currentMonth, allTrades]);
    const router = useRouter();
    const dispatch = useAppDispatch();
    const isDialogOpenRef = useRef(isDialogOpen);
    isDialogOpenRef.current = isDialogOpen;
    const [dirtyByDay, setDirtyByDay] = useState<Record<string, boolean>>({});
    const [discardDayKey, setDiscardDayKey] = useState<string | null>(null);
    const [pendingJournalHref, setPendingJournalHref] = useState<string | null>(null);

    // Close any open day drawers on unmount so returning to Calendar restores a clean workspace
    useEffect(() => {
        return () => {
            Object.entries(isDialogOpenRef.current).forEach(([key, open]) => {
                if (open) {
                    dispatch(setIsDialogOpen({ key, value: false }));
                }
            });
        };
    }, [dispatch]);

    const toggleDialog = useCallback((dayKey: string, open: boolean) => {
        dispatch(setIsDialogOpen({ key: dayKey, value: open }));
    }, [dispatch]);

    const forceCloseBlankSheet = useCallback((dayKey: string) => {
        setDirtyByDay((prev) => {
            if (!prev[dayKey]) return prev;
            const next = { ...prev };
            delete next[dayKey];
            return next;
        });
        setDiscardDayKey(null);
        setPendingJournalHref(null);
        toggleDialog(dayKey, false);
    }, [toggleDialog]);

    const requestCloseBlankSheet = useCallback((dayKey: string) => {
        if (dirtyByDay[dayKey]) {
            setDiscardDayKey(dayKey);
            return;
        }
        forceCloseBlankSheet(dayKey);
    }, [dirtyByDay, forceCloseBlankSheet]);

    const handleBlankSheetOpenChange = useCallback((dayKey: string, open: boolean, hasAnyTrade: boolean) => {
        if (open) {
            toggleDialog(dayKey, true);
            return;
        }
        if (!hasAnyTrade && dirtyByDay[dayKey]) {
            setDiscardDayKey(dayKey);
            return;
        }
        forceCloseBlankSheet(dayKey);
    }, [dirtyByDay, forceCloseBlankSheet, toggleDialog]);

    const handleDirtyChange = useCallback((dayKey: string, dirty: boolean) => {
        setDirtyByDay((prev) => (prev[dayKey] === dirty ? prev : { ...prev, [dayKey]: dirty }));
        if (!dirty) {
            setDiscardDayKey((prev) => (prev === dayKey ? null : prev));
        }
    }, []);

    const handleConfirmDiscard = useCallback((dayKey: string) => {
        const nextHref = pendingJournalHref;
        forceCloseBlankSheet(dayKey);
        if (nextHref) {
            router.push(nextHref);
        }
    }, [forceCloseBlankSheet, pendingJournalHref, router]);

    const handleJournalLinkClick = useCallback((dayKey: string, href: string) => {
        if (dirtyByDay[dayKey]) {
            setPendingJournalHref(href);
            setDiscardDayKey(dayKey);
            return;
        }
        forceCloseBlankSheet(dayKey);
        router.push(href);
    }, [dirtyByDay, forceCloseBlankSheet, router]);

    const activeMonth = month ?? dayjs().month();
    const todayKey = dayjs().format("DD-MM-YYYY");
    const weekdayLabels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

    return (
        <div className="flex h-full min-h-[620px] w-full min-w-0 flex-col">
            <div className="sticky top-0 z-20 grid shrink-0 grid-cols-7 border-b border-zinc-200 bg-zinc-50 text-xs font-medium text-zinc-600">
                {weekdayLabels.map((label) => (
                    <div key={label} className="px-2.5 py-2 text-left">
                        {label}
                    </div>
                ))}
            </div>
            <div
                style={{
                    gridTemplateRows: `repeat(${currentMonth.length}, minmax(92px, 1fr))`,
                }}
                className="grid flex-1 min-h-0 w-full min-w-0 grid-cols-7 gap-[1px] bg-zinc-200 p-[1px]"
            >
                {currentMonth.map((week, i) => (
                    <div key={i} className="grid grid-cols-7 col-span-7 row-span-1 gap-[1px]">
                        {week.map((day) => {
                            const dayKey = day.format("DD-MM-YYYY");
                            const hasJournalEntry = journalDates.has(dayKey);
                            const hasTradeDetails =
                                tradeDetailsForEachDay[dayKey] !== undefined;
                            const netPnL = trades[dayKey];
                            const hasClosedTrades = netPnL !== undefined;

                            const counts = dayExecutionCounts[dayKey] ?? { closed: 0, open: 0 };
                            const closedEventsCount = counts.closed;
                            const openTradesCount = counts.open;

                            const hasAnyTrade =
                                hasTradeDetails || hasClosedTrades || closedEventsCount > 0 || openTradesCount > 0;
                            const isToday = dayKey === todayKey;
                            const isOutsideMonth = day.month() !== activeMonth;
                            const rawUsEvent = usMarketEvents[dayKey];
                            const usEvent =
                                rawUsEvent && rawUsEvent.status !== "federal-open"
                                    ? rawUsEvent
                                    : undefined;

                            // Heatmap cell background
                            let cellBg = isOutsideMonth
                                ? "bg-zinc-50/70 hover:bg-zinc-100/80"
                                : "bg-white hover:bg-zinc-50/90";
                            if (hasClosedTrades && netPnL > 0) {
                                cellBg =
                                    "bg-emerald-50/60 hover:bg-emerald-100/70 border-emerald-200/50";
                            } else if (hasClosedTrades && netPnL < 0) {
                                cellBg =
                                    "bg-rose-50/60 hover:bg-rose-100/70 border-rose-200/50";
                            } else if (hasClosedTrades && netPnL === 0) {
                                cellBg = "bg-zinc-50 hover:bg-zinc-100";
                            } else if (openTradesCount > 0 || closedEventsCount > 0) {
                                cellBg = "bg-sky-50/40 hover:bg-sky-100/60";
                            }

                            return (
                                <Sheet
                                    key={dayKey}
                                    open={!!isDialogOpen[dayKey]}
                                    onOpenChange={(open) => handleBlankSheetOpenChange(dayKey, open, hasAnyTrade)}
                                >
                                    <div
                                        className={`group relative flex min-h-0 min-w-0 flex-col transition-colors ${cellBg}`}
                                    >
                                        <SheetTrigger asChild>
                                            <button
                                                type="button"
                                                aria-label={`${day.format("dddd, MMMM D, YYYY")}. ${hasAnyTrade ? "Open day review" : "Add a trade"}${hasJournalEntry ? ". Journal entry recorded" : ""}${usEvent ? `. ${usEvent.name}: ${usEvent.detail}` : ""}`}
                                                className="flex h-full min-h-0 w-full flex-col justify-between p-2 text-left select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-zinc-500"
                                            >
                                            {/* Top Row: Day Number, Open Lot Count & US Holiday Badge */}
                                            <div className="w-full min-w-0 space-y-1">
                                                <div className={`flex items-center justify-between ${hasJournalEntry ? "pr-8" : ""}`}>
                                                    <div
                                                        className={`${
                                                            isToday
                                                                ? "w-6 h-6 rounded-full bg-amber-700 text-white font-bold text-xs flex items-center justify-center shadow-xs"
                                                                : isOutsideMonth
                                                                ? "text-xs font-medium text-zinc-500"
                                                                : "text-xs font-semibold text-zinc-700"
                                                        }`}
                                                    >
                                                        {day.date() === 1
                                                            ? day.format("MMM D")
                                                            : day.format("D")}
                                                    </div>

                                                    <div className="flex items-center gap-1">
                                                        {openTradesCount > 0 && (
                                                            <span
                                                                className="rounded border border-sky-200/80 bg-sky-100/90 px-1.5 py-0.5 font-mono text-xs font-semibold tabular-nums text-sky-800"
                                                            >
                                                                {openTradesCount}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>

                                                {usEvent && (
                                                    <div
                                                        title={`${usEvent.name} — ${usEvent.detail}`}
                                                        className={`truncate rounded px-1.5 py-0.5 text-xs font-medium ${
                                                            usEvent.status === "early-close"
                                                                ? "border border-amber-200 bg-amber-50 text-amber-800"
                                                                : "border border-zinc-200 bg-zinc-100 text-zinc-700"
                                                        }`}
                                                    >
                                                        {usEvent.status === "early-close"
                                                            ? `1 PM ET · ${usEvent.shortLabel}`
                                                            : `Closed · ${usEvent.shortLabel}`}
                                                    </div>
                                                )}
                                            </div>

                                            {/* Center / Bottom: Financial P&L Metric */}
                                            <div className="mt-auto pt-2">
                                                {hasClosedTrades ? (
                                                    <div className="min-w-0">
                                                        <p
                                                            className={`truncate font-mono text-sm font-bold tabular-nums tracking-tight ${
                                                                netPnL > 0
                                                                    ? "text-emerald-700"
                                                                    : netPnL < 0
                                                                    ? "text-rose-700"
                                                                    : "text-zinc-600"
                                                            }`}
                                                        >
                                                            {netPnL > 0 ? "+$" : netPnL < 0 ? "-$" : "$"}
                                                            {Math.abs(netPnL).toLocaleString(
                                                                "en-US",
                                                                {
                                                                    minimumFractionDigits: 2,
                                                                    maximumFractionDigits: 2,
                                                                }
                                                            )}
                                                        </p>
                                                    </div>
                                                ) : openTradesCount > 0 ? (
                                                    <div className="text-left">
                                                        <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-sky-800">
                                                            <span className="h-1.5 w-1.5 rounded-full bg-sky-600" aria-hidden="true" />
                                                            Open lot
                                                        </span>
                                                    </div>
                                                ) : closedEventsCount > 0 ? (
                                                    <div className="text-left">
                                                        <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-sky-800">
                                                            <span className="h-1.5 w-1.5 rounded-full bg-sky-600" aria-hidden="true" />
                                                            {closedEventsCount} {closedEventsCount === 1 ? "event" : "events"}
                                                        </span>
                                                    </div>
                                                ) : (
                                                    <div className="h-5 flex items-center justify-end opacity-0 group-hover:opacity-100 transition-opacity">
                                                        <span className="inline-flex items-center gap-1 rounded bg-zinc-100 px-1.5 py-0.5 text-xs font-medium text-zinc-700">
                                                            <Plus className="w-3 h-3" aria-hidden="true" /> Add
                                                        </span>
                                                    </div>
                                                )}
                                            </div>
                                            </button>
                                        </SheetTrigger>

                                        {hasJournalEntry && (
                                            <Link
                                                href={`/private/journal/${day.format("YYYY/MM/DD")}`}
                                                aria-label={`Open journal entry for ${day.format("MMMM D, YYYY")}`}
                                                className="absolute right-2 top-2 z-10 inline-flex h-7 w-7 items-center justify-center rounded text-amber-800 transition-colors hover:bg-amber-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                                            >
                                                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                                            </Link>
                                        )}
                                    </div>

                                    <SheetContent className="w-[500px] sm:max-w-[540px] p-0">
                                        {hasAnyTrade ? (
                                            <DayTradeDrawer
                                                day={day}
                                                dayKey={dayKey}
                                                allTrades={allTrades}
                                                netPnL={netPnL}
                                                openTradesCount={openTradesCount}
                                                hasJournalEntry={hasJournalEntry}
                                                usEvent={usEvent}
                                                onClose={() =>
                                                    toggleDialog(dayKey, false)
                                                }
                                            />
                                        ) : (
                                            <div className="flex flex-col h-full">
                                                {usEvent && (
                                                    <div className="px-6 pt-5 pr-12 shrink-0">
                                                        <MarketStatusNotice event={usEvent} />
                                                    </div>
                                                )}
                                                <div className="p-6 flex-1 min-h-0 flex flex-col overflow-hidden">
                                                    <TradeDialog
                                                        day={day}
                                                        onRequestClose={() => forceCloseBlankSheet(dayKey)}
                                                        onAttemptClose={() => requestCloseBlankSheet(dayKey)}
                                                        onDirtyChange={(dirty) => handleDirtyChange(dayKey, dirty)}
                                                        discardPromptOpen={discardDayKey === dayKey}
                                                        onCancelDiscard={() => {
                                                            setDiscardDayKey(null);
                                                            setPendingJournalHref(null);
                                                        }}
                                                        onConfirmDiscard={() => handleConfirmDiscard(dayKey)}
                                                        headerAction={
                                                            <button
                                                                type="button"
                                                                onClick={() => handleJournalLinkClick(dayKey, `/private/journal/${day.format("YYYY/MM/DD")}`)}
                                                                className="-mr-1.5 inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 transition-colors"
                                                            >
                                                                <FileText className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
                                                                <span>{hasJournalEntry ? "Review journal" : "Write journal"}</span>
                                                            </button>
                                                        }
                                                    />
                                                </div>
                                            </div>
                                        )}
                                    </SheetContent>
                                </Sheet>
                            );
                        })}
                    </div>
                ))}
            </div>
        </div>
    );
}
