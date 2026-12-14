"use client";

import { useAppDispatch, useAppSelector } from "@/redux/store";
import { useEffect, useState, useMemo, useRef } from "react";
import { ChevronDown, Search } from "lucide-react";
import {
    Select,
    SelectContent,
    SelectGroup,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "./ui/select";
import { Popover, PopoverTrigger, PopoverContent } from "./ui/popover";
import { Checkbox } from "./ui/checkbox";
import { Input } from "./ui/input";
import {
    setFilteredTrades,
    setSortBy,
    setTimeframe,
    setActiveTab,
} from "@/redux/slices/historyPageSlice";
import { DatePickerWithRange } from "./history/DatePicker";
import { DateRange } from "react-day-picker";
import { Tabs, TabsList, TabsTrigger } from "./ui/tabs";
import { filterTradesBySymbolsAndDate } from "@/features/history/sortTrades";
import { aggregateOpenPositions } from "@/features/positions/aggregatePositions";
import { SortByType, TimeframeType } from "@/types";

const VALID_SORTS = new Set<SortByType>(["symbolName", "positionType", "openDate", "closeDate", "result"]);
const VALID_PERIODS = new Set<TimeframeType>(["allHistory", "today", "thisWeek", "thisMonth"]);

const parseISODateParam = (value: string | null): Date | undefined => {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
    const [y, m, d] = value.split("-").map(Number);
    const parsed = new Date(y, m - 1, d);
    return Number.isNaN(parsed.getTime()) ? undefined : parsed;
};

const toISODateParam = (date: Date): string => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
};

export default function Filtering({
    isStatisticsPage,
}: {
    isStatisticsPage: boolean;
}) {
    const [selectedSymbols, setSelectedSymbols] = useState<string[] | null>(null);
    const [searchQuery, setSearchQuery] = useState("");
    const [dateRange, setDateRange] = useState<DateRange | null>(null);
    const [urlHydrated, setUrlHydrated] = useState(false);
    const hasHydratedUrl = useRef(false);

    const trades = useAppSelector((state) => state.tradeRecords.listOfTrades);
    const sortBy = useAppSelector((state) => state.history.sortBy);
    const timeframe = useAppSelector((state) => state.history.timeframe);
    const activeTab = useAppSelector((state) => state.history.activeTab);
    const filterResetVersion = useAppSelector((state) => state.history.filterResetVersion);
    const lastResetVersion = useRef(filterResetVersion);

    const dispatch = useAppDispatch();

    // Sync initial URL query params into filter state on mount (no SSR/hydration mismatch).
    useEffect(() => {
        if (typeof window === "undefined" || hasHydratedUrl.current) return;
        hasHydratedUrl.current = true;
        const params = new URLSearchParams(window.location.search);

        const symbolsParam = params.get("symbols");
        if (symbolsParam !== null) {
            setSelectedSymbols(symbolsParam === "" ? [] : symbolsParam.split(",").filter(Boolean));
        }

        if (!isStatisticsPage) {
            const tabParam = params.get("tab");
            if (tabParam === "closed") dispatch(setActiveTab("closedTrades"));
            else if (tabParam === "open") dispatch(setActiveTab("openTrades"));

            const sortParam = params.get("sort") as SortByType | null;
            if (sortParam && VALID_SORTS.has(sortParam)) {
                dispatch(setSortBy(sortParam));
            }

            const fromDate = parseISODateParam(params.get("from"));
            const toDate = parseISODateParam(params.get("to"));
            if (fromDate) {
                setDateRange({ from: fromDate, to: toDate });
                dispatch(setTimeframe("allHistory"));
            } else {
                const periodParam = params.get("period") as TimeframeType | null;
                if (periodParam && VALID_PERIODS.has(periodParam)) {
                    dispatch(setTimeframe(periodParam));
                }
            }
        }
        setUrlHydrated(true);
    }, [dispatch, isStatisticsPage]);

    // Respond to external reset requests (e.g. empty-state Clear all filters button).
    useEffect(() => {
        if (filterResetVersion !== lastResetVersion.current) {
            lastResetVersion.current = filterResetVersion;
            setSelectedSymbols(null);
            setSearchQuery("");
            setDateRange(null);
        }
    }, [filterResetVersion]);

    // Compile the unique set of all available symbol labels
    const allSymbols = useMemo(() => {
        if (!trades) return [];
        return [...new Set(
            trades
                .map(t => t.symbolName?.trim())
                .filter((s): s is string => typeof s === "string" && s.trim() !== "")
        )].sort();
    }, [trades]);

    const effectiveSelectedSymbols = useMemo(() => {
        if (selectedSymbols === null) return null;
        const available = new Set(allSymbols);
        return selectedSymbols.filter((s) => available.has(s));
    }, [selectedSymbols, allSymbols]);

    const filteredTrades = useMemo(
        () => filterTradesBySymbolsAndDate({
            trades: trades ?? [],
            selectedSymbols: effectiveSelectedSymbols,
            dateRange,
        }),
        [trades, effectiveSelectedSymbols, dateRange]
    );

    useEffect(() => {
        dispatch(setFilteredTrades(filteredTrades));
    }, [filteredTrades, dispatch]);

    const openFilteredCount = useMemo(
        () => aggregateOpenPositions(filteredTrades).length,
        [filteredTrades]
    );
    const closedFilteredCount = useMemo(
        () => filteredTrades.filter((t) => Boolean(t.closeDate && t.closeDate !== "")).length,
        [filteredTrades]
    );

    const handleToggleSymbol = (symbol: string, checked: boolean) => {
        setSelectedSymbols((current) => {
            const next = new Set(current ?? allSymbols);
            if (checked) next.add(symbol);
            else next.delete(symbol);
            return [...next];
        });
    };

    const handleSelectAll = () => {
        setSelectedSymbols(null);
    };

    const handleClearAll = () => {
        setSelectedSymbols([]);
    };

    const handleResetAllFilters = () => {
        setDateRange(null);
        setSearchQuery("");
        dispatch(setSortBy(undefined));
        dispatch(setTimeframe("allHistory"));
        setSelectedSymbols(null);
    };

    const handleDateRangeChange: React.Dispatch<
        React.SetStateAction<DateRange | null>
    > = (value) => {
        setDateRange((current) => {
            const range = typeof value === "function" ? value(current) : value;
            if (range?.from) {
                dispatch(setTimeframe("allHistory"));
            }
            return range;
        });
    };

    const handleTimeframeChange = (value: string) => {
        setDateRange(null);
        dispatch(setTimeframe(value));
    };

    const hasActiveFilters = Boolean(
        selectedSymbols !== null ||
        dateRange?.from ||
        sortBy ||
        (timeframe && timeframe !== "allHistory")
    );

    useEffect(() => {
        if (!urlHydrated || typeof window === "undefined") return;
        const params = new URLSearchParams(window.location.search);

        if (selectedSymbols !== null) {
            params.set("symbols", selectedSymbols.join(","));
        } else {
            params.delete("symbols");
        }

        if (!isStatisticsPage) {
            if (activeTab === "closedTrades") params.set("tab", "closed");
            else params.delete("tab");

            if (sortBy) params.set("sort", sortBy);
            else params.delete("sort");

            if (dateRange?.from) {
                params.set("from", toISODateParam(dateRange.from));
                if (dateRange.to) params.set("to", toISODateParam(dateRange.to));
                else params.delete("to");
                params.delete("period");
            } else {
                params.delete("from");
                params.delete("to");
                if (timeframe && timeframe !== "allHistory") params.set("period", timeframe);
                else params.delete("period");
            }
        }

        const qs = params.toString();
        const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
        window.history.replaceState(null, "", nextUrl);
    }, [urlHydrated, isStatisticsPage, selectedSymbols, activeTab, sortBy, dateRange, timeframe]);

    // Calculate Popover Trigger display label
    const triggerLabel = useMemo(() => {
        const selectedCount = effectiveSelectedSymbols?.length ?? allSymbols.length;
        const totalCount = allSymbols.length;

        if (totalCount === 0 || selectedCount === totalCount) {
            return "All Symbols";
        }
        if (selectedCount === 0) {
            return "No Symbols";
        }
        if (selectedCount === 1) {
            return effectiveSelectedSymbols?.[0] ?? "All Symbols";
        }
        if (selectedCount === 2) {
            return effectiveSelectedSymbols?.slice(0, 2).join(", ") ?? "All Symbols";
        }
        return `${effectiveSelectedSymbols?.slice(0, 2).join(", ")} +${selectedCount - 2}`;
    }, [effectiveSelectedSymbols, allSymbols]);

    const filteredSymbols = useMemo(() => {
        const query = searchQuery.trim().toLowerCase();
        if (!query) return allSymbols;
        return allSymbols.filter(s => s.toLowerCase().includes(query));
    }, [allSymbols, searchQuery]);

    return (
        <div className="px-4 py-3 border-b border-zinc-200 bg-white flex flex-wrap items-center justify-between gap-2.5 text-zinc-800 w-full max-w-none">
            {/* Unified filters row */}
            <div className="flex flex-wrap items-center gap-2">
                {/* Searchable symbol filter */}
                <Popover>
                    <PopoverTrigger asChild>
                        <button
                            type="button"
                            aria-label={`Filter symbols. ${triggerLabel}`}
                            className="flex items-center justify-between w-[156px] h-8 px-2.5 text-[13px] border border-zinc-200 rounded-md bg-white hover:bg-zinc-50 transition-colors shadow-xs font-medium text-zinc-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
                        >
                            <span className="flex items-center gap-1.5 truncate">
                                <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
                                <span className="truncate">{triggerLabel}</span>
                            </span>
                            <ChevronDown className="w-3 h-3 text-zinc-400 shrink-0" aria-hidden="true" />
                        </button>
                    </PopoverTrigger>
                    <PopoverContent className="w-64 p-3 flex flex-col gap-2 bg-white border border-zinc-200 text-zinc-800 shadow-md" align="start">
                        <div className="flex items-center justify-between border-b border-zinc-100 pb-2">
                            <span className="text-xs font-semibold text-zinc-500">Symbols</span>
                            <div className="flex items-center gap-1.5">
                                <button
                                    type="button"
                                    onClick={handleSelectAll}
                                    className="inline-flex min-h-6 items-center rounded px-1.5 text-xs font-medium text-zinc-700 transition-colors hover:text-zinc-900"
                                >
                                    All
                                </button>
                                <span aria-hidden="true" className="text-xs text-zinc-500">|</span>
                                <button
                                    type="button"
                                    onClick={handleClearAll}
                                    className="inline-flex min-h-6 items-center rounded px-1.5 text-xs font-medium text-zinc-700 transition-colors hover:text-rose-700"
                                >
                                    Deselect all
                                </button>
                            </div>
                        </div>
                        <Input
                            aria-label="Search symbols"
                            placeholder="Search symbol…"
                            spellCheck={false}
                            autoComplete="off"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="h-8 text-[13px] bg-zinc-50/50 border-zinc-200 text-zinc-800 placeholder:text-zinc-500 focus-visible:ring-zinc-400"
                        />
                        <div className="max-h-56 overflow-y-auto flex flex-col gap-1 pr-1 mt-1">
                            {filteredSymbols.length === 0 ? (
                                <p className="text-xs text-zinc-500 text-center py-4">No matching symbols</p>
                            ) : (
                                filteredSymbols.map((symbol) => (
                                    <label
                                        key={symbol}
                                        className="flex items-center gap-2.5 px-2 py-1.5 rounded-md hover:bg-zinc-50 cursor-pointer text-[13px] text-zinc-700 font-medium transition-colors"
                                    >
                                        <Checkbox
                                            aria-label={`Include ${symbol}`}
                                            checked={effectiveSelectedSymbols === null || effectiveSelectedSymbols.includes(symbol)}
                                            onCheckedChange={(checked) => handleToggleSymbol(symbol, !!checked)}
                                        />
                                        <span className="truncate" translate="no">{symbol}</span>
                                    </label>
                                ))
                            )}
                        </div>
                    </PopoverContent>
                </Popover>

                {!isStatisticsPage && (
                    <>
                        {/* Open / Closed tab toggle */}
                        <Tabs
                            value={activeTab === "openTrades" ? "open-trades" : "close-trades"}
                            onValueChange={(value) => {
                                const nextTab = value === "open-trades" ? "openTrades" : "closedTrades";
                                dispatch(setActiveTab(nextTab));
                                if (nextTab === "openTrades" && (sortBy === "closeDate" || sortBy === "result")) {
                                    dispatch(setSortBy(undefined));
                                }
                            }}
                            className="h-8"
                        >
                            <TabsList className="grid w-auto min-w-[158px] grid-cols-2 h-8 bg-zinc-100 border border-zinc-200 p-0.5 rounded-md">
                                <TabsTrigger value="open-trades" className="text-[13px] text-zinc-600 h-7 py-0 px-2.5 font-medium data-[state=active]:bg-white data-[state=active]:text-zinc-900 data-[state=active]:shadow-xs">
                                    Open ({openFilteredCount})
                                </TabsTrigger>
                                <TabsTrigger value="close-trades" className="text-[13px] text-zinc-600 h-7 py-0 px-2.5 font-medium data-[state=active]:bg-white data-[state=active]:text-zinc-900 data-[state=active]:shadow-xs">
                                    Closed ({closedFilteredCount})
                                </TabsTrigger>
                            </TabsList>
                        </Tabs>

                        {/* Unified Period & Date Range */}
                        <DatePickerWithRange
                            setDateRangeForFiltering={handleDateRangeChange}
                            dateRange={dateRange}
                            timeframe={timeframe || "allHistory"}
                            onTimeframeChange={handleTimeframeChange}
                        />

                        {/* Sort */}
                        <Select
                            value={sortBy || "default"}
                            onValueChange={(value) => dispatch(setSortBy(value === "default" ? undefined : value))}
                        >
                            <SelectTrigger aria-label="Sort trades" className="w-[132px] h-8 text-[13px] bg-white border-zinc-200 text-zinc-700 shadow-xs focus-visible:ring-zinc-400">
                                <SelectValue placeholder="Sort by" />
                            </SelectTrigger>
                            <SelectContent className="bg-white border-zinc-200 text-zinc-800">
                                <SelectGroup>
                                    <SelectItem value="default">Default order</SelectItem>
                                    <SelectItem value="symbolName">Symbol</SelectItem>
                                    <SelectItem value="positionType">Type</SelectItem>
                                    <SelectItem value="openDate">Open date</SelectItem>
                                    {activeTab !== "openTrades" && (
                                        <>
                                            <SelectItem value="closeDate">Close date</SelectItem>
                                            <SelectItem value="result">Result</SelectItem>
                                        </>
                                    )}
                                </SelectGroup>
                            </SelectContent>
                        </Select>
                    </>
                )}
            </div>

            {/* Clear Filters — shown only when filters are active */}
            {!isStatisticsPage && hasActiveFilters && (
                <button
                    type="button"
                    onClick={handleResetAllFilters}
                    className="h-8 text-[13px] text-zinc-600 hover:text-zinc-900 transition-colors font-medium px-2.5 bg-white hover:bg-zinc-50 rounded-md border border-zinc-200 shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 shrink-0"
                >
                    Clear filters
                </button>
            )}
        </div>
    );
}
