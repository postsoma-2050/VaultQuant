"use client";

import { ReactNode, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Landmark } from "lucide-react";

import { CustomButton } from "@/components/CustomButton";

import {
    Select,
    SelectContent,
    SelectGroup,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import {
    setCalendarType,
    setIsDialogOpen,
    setMonthView,
    setShowUSCalendar,
    setYearView,
} from "@/redux/slices/calendarSlice";
import dayjs from "dayjs";
import { months } from "@/data/data";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { TradeDialog } from "@/components/trade-dialog";

export default function CalendarLayout({ children }: { children: ReactNode }) {
    const [isDataLoaded, setIsDataLoaded] = useState(false);

    useEffect(() => {
        document.title = "Calendar · VaultQuant";
    }, []);

    const { month, year } = useAppSelector((state) => state.calendar.monthView);
    const yearView = useAppSelector((state) => state.calendar.yearView);
    const calendarView = useAppSelector((state) => state.calendar.calendarType);
    const isDialogOpen = useAppSelector((state) => state.calendar.isDialogOpen);
    const showUSCalendar = useAppSelector((state) => state.calendar.showUSCalendar);

    const currentMonth = dayjs().month();
    const currentYear = dayjs().year();

    const monthTradeSummaryForMonthView = useAppSelector(
        (state) => state.tradeRecords.yearViewSummary
    );
    const listOfTrades = useAppSelector(
        (state) => state.tradeRecords.listOfTrades
    );

    const monthViewTotal =
        monthTradeSummaryForMonthView[`${(month ?? currentMonth) + 1}-${year ?? currentYear}`];

    const yearTradeSummaryForYearView = useAppSelector(
        (state) => state.tradeRecords.totalOfParticularYearSummary
    );

    useEffect(() => {
        if (
            listOfTrades !== null &&
            monthTradeSummaryForMonthView !== undefined &&
            yearTradeSummaryForYearView !== undefined
        ) {
            setIsDataLoaded(true);
        }
    }, [listOfTrades, monthTradeSummaryForMonthView, yearTradeSummaryForYearView]);

    const yearViewTotal = yearTradeSummaryForYearView[yearView ?? currentYear];

    const dispatch = useAppDispatch();

    useEffect(() => {
        if (typeof window === "undefined") return;
        const stored = window.localStorage.getItem("vaultquant.showUSCalendar");
        if (stored === "false") {
            dispatch(setShowUSCalendar(false));
        } else if (stored === "true") {
            dispatch(setShowUSCalendar(true));
        }
    }, [dispatch]);

    const handleToggleUSCalendar = () => {
        const next = !showUSCalendar;
        dispatch(setShowUSCalendar(next));
        if (typeof window !== "undefined") {
            window.localStorage.setItem("vaultquant.showUSCalendar", String(next));
        }
    };

    const handleNextMonth = () => {
        if (month === undefined || year === undefined) {
            if (currentMonth === 11) {
                dispatch(setMonthView({ month: 0, year: currentYear + 1 }));
            } else {
                dispatch(
                    setMonthView({ month: currentMonth + 1, year: currentYear })
                );
            }
        } else {
            if (month === 11) {
                dispatch(setMonthView({ month: 0, year: year + 1 }));
            } else {
                dispatch(setMonthView({ month: month + 1, year: year }));
            }
        }
    };

    const handlePrevMonth = () => {
        if (month === undefined || year === undefined) {
            if (currentMonth === 0) {
                dispatch(setMonthView({ month: 11, year: currentYear - 1 }));
            } else {
                dispatch(
                    setMonthView({ month: currentMonth - 1, year: currentYear })
                );
            }
        } else {
            if (month === 0) {
                dispatch(setMonthView({ month: 11, year: year - 1 }));
            } else {
                dispatch(setMonthView({ month: month - 1, year: year }));
            }
        }
    };

    const handleNextYear = () => {
        if (yearView === undefined) {
            dispatch(setYearView(currentYear + 1));
        } else {
            dispatch(setYearView(yearView + 1));
        }
    };

    const handlePrevYear = () => {
        if (yearView === undefined) {
            dispatch(setYearView(currentYear - 1));
        } else {
            dispatch(setYearView(yearView - 1));
        }
    };

    const handleReturnToToday = () => {
        dispatch(setMonthView({ month: currentMonth, year: currentYear }));
        dispatch(setYearView(currentYear));
    };

    if (!isDataLoaded) {
        return (
            <div role="status" aria-label="Loading calendar" className="flex h-full min-h-[360px] flex-col">
                <div className="flex items-center justify-between border-b border-zinc-200 px-3 py-3 md:px-6">
                    <div className="flex items-center gap-2.5">
                        <div className="h-9 w-14 animate-pulse rounded-md bg-zinc-200" />
                        <div className="h-5 w-px bg-zinc-200 max-sm:hidden" />
                        <div className="h-9 w-[138px] animate-pulse rounded-md bg-zinc-200" />
                        <div className="h-8 w-36 animate-pulse rounded-md bg-zinc-200" />
                    </div>
                    <div className="h-8 w-44 animate-pulse rounded-md bg-zinc-200" />
                </div>
                <div className="grid flex-1 grid-cols-7 gap-px bg-zinc-200 p-px">
                    {Array.from({ length: 35 }).map((_, idx) => (
                        <div key={idx} className="bg-white p-2">
                            <div className="h-3 w-5 animate-pulse rounded bg-zinc-100" />
                        </div>
                    ))}
                </div>
            </div>
        );
    }

    const activeTotal = calendarView === "Month" ? monthViewTotal : yearViewTotal;
    const activeMonth = month ?? currentMonth;
    const activeMonthYear = year ?? currentYear;
    const activeYearView = yearView ?? currentYear;
    const isAtToday =
        calendarView === "Month"
            ? activeMonth === currentMonth && activeMonthYear === currentYear
            : activeYearView === currentYear;

    const navStepButtonClass =
        "inline-flex h-full w-9 items-center justify-center text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-zinc-400";
    const prevLabel = calendarView === "Month" ? "Previous month" : "Previous year";
    const nextLabel = calendarView === "Month" ? "Next month" : "Next year";
    const todayTitle = isAtToday
        ? calendarView === "Month"
            ? "Already viewing current month"
            : "Already viewing current year"
        : calendarView === "Month"
        ? "Jump to current month"
        : "Jump to current year";

    return (
        <div className="flex h-full min-h-0 flex-col">
            <div
                className={`flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-3 py-3 md:px-6 ${calendarView === "Month" ? "max-md:flex-col" : ""}`}>
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 md:gap-5">
                    <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                        <Sheet
                            open={!!isDialogOpen["any"]}
                            onOpenChange={(open) =>
                                dispatch(
                                    setIsDialogOpen({
                                        key: "any",
                                        value: open,
                                    })
                                )
                            }>
                            <SheetTrigger asChild>
                                <CustomButton isBlack>New</CustomButton>
                            </SheetTrigger>
                            <SheetContent>
                                <TradeDialog
                                    day={undefined}
                                    onRequestClose={() =>
                                        dispatch(setIsDialogOpen({ key: "any", value: false }))
                                    }
                                />
                            </SheetContent>
                        </Sheet>
                        <div className="h-5 w-px bg-zinc-200 max-sm:hidden" aria-hidden="true" />
                        <div
                            role="group"
                            aria-label="Calendar navigation"
                            className="inline-flex h-9 items-center overflow-hidden rounded-md border border-zinc-200 bg-white divide-x divide-zinc-200"
                        >
                            <button
                                type="button"
                                onClick={
                                    calendarView === "Month"
                                        ? handlePrevMonth
                                        : handlePrevYear
                                }
                                aria-label={prevLabel}
                                title={prevLabel}
                                className={navStepButtonClass}
                            >
                                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <button
                                type="button"
                                disabled={isAtToday}
                                aria-disabled={isAtToday}
                                onClick={handleReturnToToday}
                                title={todayTitle}
                                className={`inline-flex h-full items-center justify-center px-3 text-sm font-medium ${
                                    isAtToday
                                        ? "bg-zinc-50 text-zinc-400 cursor-default select-none"
                                        : "bg-white text-zinc-800 transition-colors hover:bg-zinc-100 hover:text-zinc-950 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-zinc-400"
                                }`}
                            >
                                Today
                            </button>
                            <button
                                type="button"
                                onClick={
                                    calendarView === "Month"
                                        ? handleNextMonth
                                        : handleNextYear
                                }
                                aria-label={nextLabel}
                                title={nextLabel}
                                className={navStepButtonClass}
                            >
                                <ChevronRight className="h-4 w-4" aria-hidden="true" />
                            </button>
                        </div>
                    </div>
                    <div>
                        <h1 className="text-xl md:text-2xl font-semibold tracking-tight text-zinc-900 text-center md:text-start">
                            {calendarView === "Month"
                                ? `${months[month ?? currentMonth]} ${year ?? currentYear}`
                                : `${yearView ?? currentYear}`}
                        </h1>
                    </div>
                </div>
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-2.5 md:gap-3">
                    <button
                        type="button"
                        aria-pressed={showUSCalendar}
                        onClick={handleToggleUSCalendar}
                        className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 ${
                            showUSCalendar
                                ? "border-zinc-900 bg-zinc-900 text-white hover:bg-zinc-800"
                                : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50"
                        }`}
                    >
                        <Landmark className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>US holidays</span>
                    </button>
                    <div className="rounded-md border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-600">
                        <span>Realized P&amp;L: </span>
                        <span
                            className={`font-mono font-semibold tabular-nums ${
                                activeTotal !== undefined && activeTotal > 0
                                    ? "text-emerald-700"
                                    : activeTotal !== undefined && activeTotal < 0
                                    ? "text-rose-700"
                                    : "text-zinc-700"
                            }`}
                        >
                            {activeTotal !== undefined
                                ? `${activeTotal > 0 ? "+$" : activeTotal < 0 ? "-$" : "$"}${Math.abs(Number(activeTotal)).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                                : "$0.00"}
                        </span>
                    </div>
                    <Select
                        value={calendarView}
                        onValueChange={(value) => {
                            dispatch(setCalendarType(value));
                            if (value === "Year") {
                                dispatch(setYearView(year ?? currentYear));
                            } else {
                                dispatch(
                                    setMonthView({
                                        month: month ?? currentMonth,
                                        year: yearView ?? year ?? currentYear,
                                    })
                                );
                            }
                        }}>
                        <SelectTrigger aria-label="Calendar view" className="w-[100px]">
                            <SelectValue placeholder="Month" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectGroup>
                                <SelectItem value="Year">Year</SelectItem>
                                <SelectItem value="Month">Month</SelectItem>
                                {/* <SelectItem value="Day">Day</SelectItem> */}
                            </SelectGroup>
                        </SelectContent>
                    </Select>
                </div>
            </div>
            <section className="min-h-0 flex-1 overflow-auto">
                {children}
            </section>
        </div>
    );
}
