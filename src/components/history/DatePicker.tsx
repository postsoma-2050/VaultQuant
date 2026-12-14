"use client";

import * as React from "react";
import { CalendarIcon } from "lucide-react";
import { DateRange } from "react-day-picker";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@/components/ui/popover";

interface DatePickerWithRangeProps
    extends React.HTMLAttributes<HTMLDivElement> {
    setDateRangeForFiltering: React.Dispatch<
        React.SetStateAction<DateRange | null>
    >;
    dateRange: DateRange | null;
    timeframe?: string;
    onTimeframeChange?: (value: string) => void;
}

const PERIOD_PRESETS = [
    { value: "allHistory", label: "All history" },
    { value: "today", label: "Today" },
    { value: "thisWeek", label: "Last 7 days" },
    { value: "thisMonth", label: "This month" },
] as const;

export function DatePickerWithRange({
    className,
    setDateRangeForFiltering,
    dateRange,
    timeframe = "allHistory",
    onTimeframeChange,
}: DatePickerWithRangeProps) {
    const formatDate = (value: Date) =>
        new Intl.DateTimeFormat("en-US", {
            month: "short",
            day: "2-digit",
            year: "numeric",
        }).format(value);

    const [open, setOpen] = React.useState(false);
    const [date, setDate] = React.useState<DateRange | undefined>(
        dateRange || { from: undefined, to: undefined }
    );

    React.useEffect(() => {
        setDate(dateRange || { from: undefined, to: undefined });
    }, [dateRange]);

    const activePreset = PERIOD_PRESETS.find((preset) => preset.value === timeframe);
    const hasCustomRange = Boolean(date?.from);
    const isFiltered = hasCustomRange || (Boolean(timeframe) && timeframe !== "allHistory");

    return (
        <div className={cn("grid gap-2", className)}>
            <Popover open={open} onOpenChange={setOpen}>
                <PopoverTrigger asChild>
                    <Button
                        type="button"
                        id="date"
                        aria-label="Filter by period or date range"
                        variant={"outline"}
                        className={cn(
                            "min-w-[144px] w-auto h-8 px-2.5 text-[13px] bg-white border-zinc-200 hover:bg-zinc-50 font-medium shadow-xs justify-start text-left focus-visible:ring-2 focus-visible:ring-zinc-400",
                            isFiltered ? "text-zinc-900" : "text-zinc-600"
                        )}>
                        <CalendarIcon className="w-3.5 h-3.5 mr-1.5 text-zinc-400 shrink-0" aria-hidden="true" />
                        <span className="truncate font-mono tabular-nums text-[12.5px]">
                            {date?.from ? (
                                date.to ? (
                                    <>
                                        {formatDate(date.from)} – {formatDate(date.to)}
                                    </>
                                ) : (
                                    formatDate(date.from)
                                )
                            ) : (
                                <span className="font-sans text-[13px]">{activePreset?.label ?? "All history"}</span>
                            )}
                        </span>
                    </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0 overflow-hidden" align="start">
                    <div className="flex flex-col sm:flex-row">
                        {onTimeframeChange && (
                            <div className="flex sm:flex-col gap-1 border-b sm:border-b-0 sm:border-r border-zinc-200 bg-zinc-50/70 p-2 sm:w-36 shrink-0">
                                <span className="hidden sm:block px-2 py-1 text-[11px] font-semibold text-zinc-500">
                                    Period
                                </span>
                                {PERIOD_PRESETS.map((preset) => {
                                    const isActive = !hasCustomRange && timeframe === preset.value;
                                    return (
                                        <button
                                            key={preset.value}
                                            type="button"
                                            aria-pressed={isActive}
                                            onClick={() => {
                                                onTimeframeChange(preset.value);
                                                setOpen(false);
                                            }}
                                            className={cn(
                                                "rounded-md px-2 py-1.5 text-left text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400",
                                                isActive
                                                    ? "bg-zinc-900 text-white"
                                                    : "text-zinc-700 hover:bg-zinc-200/60 hover:text-zinc-900"
                                            )}
                                        >
                                            {preset.label}
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                        <div>
                            <Calendar
                                initialFocus
                                mode="range"
                                defaultMonth={date?.from}
                                selected={date}
                                onSelect={(newRange) => {
                                    setDate(newRange);
                                    setDateRangeForFiltering(newRange ?? null);
                                    if (newRange?.from && newRange?.to) {
                                        setOpen(false);
                                    }
                                }}
                                numberOfMonths={1}
                            />
                            {date?.from && (
                                <div className="border-t border-zinc-200 px-3 py-2 flex justify-end bg-zinc-50">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setDate({ from: undefined, to: undefined });
                                            setDateRangeForFiltering(null);
                                            setOpen(false);
                                        }}
                                        className="text-xs font-medium text-zinc-600 hover:text-zinc-900 underline"
                                    >
                                        Clear range
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </PopoverContent>
            </Popover>
        </div>
    );
}
