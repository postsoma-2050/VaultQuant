"use client";

import * as React from "react";
import { CalendarIcon, ChevronDown, RefreshCw, Sparkles, X } from "lucide-react";
import { format } from "date-fns";
import dayjs from "dayjs";
import { Controller, UseFormReturn } from "react-hook-form";
import { z } from "zod";

import { newTradeFormSchema } from "@/zodSchema/schema";
import type { SymbolSuggestion } from "@/features/symbols/symbolSuggest";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { Calendar } from "../ui/calendar";
import { Button } from "../ui/button";
import { Label } from "../ui/label";
import { Input } from "../ui/input";
import { useAppSelector } from "@/redux/store";
import { useMarketPrices } from "@/hooks/useMarketPrices";
import { CustomFieldsSection } from "./CustomFieldsSection";
import { Trades } from "@/types";
import { PlusCircle, MinusCircle, XCircle, AlertCircle } from "lucide-react";

interface OpenDetailsTabProps {
    form: UseFormReturn<z.infer<typeof newTradeFormSchema>>;
    openDate: Date | undefined;
    setOpenDate: (date: Date | undefined) => void;
    symbolLabels: string[];
    day?: dayjs.Dayjs | undefined;
    userFieldNames: string[];
    onFieldNamesChange?: () => void;
    editMode?: boolean;
    existingTrade?: Trades;

    validationState: "idle" | "validating" | "valid" | "invalid";
    validationPrice?: number;
    setValidationState: React.Dispatch<React.SetStateAction<"idle" | "validating" | "valid" | "invalid">>;
    setValidationPrice: React.Dispatch<React.SetStateAction<number | undefined>>;
    bypassValidation: boolean;
    setBypassValidation: React.Dispatch<React.SetStateAction<boolean>>;
    onAcceptVerifiedSymbol?: (symbol: string, price: number) => void;
    onSelectExistingPosition?: (trade: Trades, mode: "add" | "reduce" | "close") => void;
}

export const OpenDetailsTab = ({
    form,
    openDate,
    setOpenDate,
    userFieldNames,
    onFieldNamesChange,
    editMode = false,
    existingTrade,
    validationState,
    validationPrice,
    setValidationState,
    setValidationPrice,
    bypassValidation,
    setBypassValidation,
    onAcceptVerifiedSymbol,
    onSelectExistingPosition,
}: OpenDetailsTabProps) => {
    const { register, control, setValue, formState: { errors } } = form;
    const [openDatePopoverOpen, setOpenDatePopoverOpen] = React.useState(false);
    const [symbolPopoverOpen, setSymbolPopoverOpen] = React.useState(false);
    const [highlightedIndex, setHighlightedIndex] = React.useState(-1);
    const [smartSuggestions, setSmartSuggestions] = React.useState<SymbolSuggestion[]>([]);
    const [suggestLoading, setSuggestLoading] = React.useState(false);
    const [suggestUsedAI, setSuggestUsedAI] = React.useState(false);
    const [suggestAiAvailable, setSuggestAiAvailable] = React.useState(true);
    const symbolComboRef = React.useRef<HTMLDivElement>(null);
    const symbolInputRef = React.useRef<HTMLInputElement>(null);
    const suggestAbortRef = React.useRef<AbortController | null>(null);

    React.useEffect(() => {
        if (!symbolPopoverOpen) return;
        const handleOutside = (event: MouseEvent) => {
            if (symbolComboRef.current && !symbolComboRef.current.contains(event.target as Node)) {
                setSymbolPopoverOpen(false);
            }
        };
        document.addEventListener("mousedown", handleOutside);
        return () => document.removeEventListener("mousedown", handleOutside);
    }, [symbolPopoverOpen]);

    const trades = useAppSelector((state) => state.tradeRecords.listOfTrades);

    const POPULAR_SYMBOLS = React.useMemo(() => [
        { symbol: "BTC-USD", label: "Bitcoin" },
        { symbol: "ETH-USD", label: "Ethereum" },
        { symbol: "SPY",     label: "S&P 500 ETF" },
        { symbol: "QQQ",     label: "Nasdaq ETF" },
        { symbol: "AAPL",    label: "Apple" },
        { symbol: "TSLA",    label: "Tesla" },
        { symbol: "NVDA",    label: "NVIDIA" },
        { symbol: "MSFT",    label: "Microsoft" },
    ], []);

    const SYMBOL_NAMES: Record<string, string> = React.useMemo(() => ({
        "BTC-USD": "Bitcoin",
        "ETH-USD": "Ethereum",
        "SPY": "S&P 500 ETF",
        "QQQ": "Nasdaq ETF",
        "AAPL": "Apple",
        "TSLA": "Tesla",
        "NVDA": "NVIDIA",
        "MSFT": "Microsoft",
        "DOGE-USD": "Dogecoin",
        "SOL-USD": "Solana",
        "ADA-USD": "Cardano",
        "XRP-USD": "XRP",
        "LINK-USD": "Chainlink",
        "LTC-USD": "Litecoin",
    }), []);

    const uniqueHistoricalSymbols = React.useMemo(() => {
        if (!trades) return [];
        return [...new Set(
            trades
                .map(t => t.symbolName?.trim())
                .filter((s): s is string => typeof s === "string" && s.trim() !== "")
        )].sort();
    }, [trades]);

    const allSymbolsToFetch = React.useMemo(() => {
        const popular = POPULAR_SYMBOLS.map(p => p.symbol);
        return [...new Set([...uniqueHistoricalSymbols, ...popular])];
    }, [uniqueHistoricalSymbols, POPULAR_SYMBOLS]);

    const { prices } = useMarketPrices(allSymbolsToFetch);

    const formSymbol = form.watch("symbolName");
    const formPositionType = form.watch("positionType");
    const formEntryPrice = form.watch("entryPrice");
    const formQuantity = form.watch("quantity");

    const cleanSymbol = React.useMemo(() => {
        return (formSymbol || "").trim().toUpperCase();
    }, [formSymbol]);

    const positionCost = React.useMemo(() => {
        const price = Number(formEntryPrice);
        const qty = Number(formQuantity);
        if (!Number.isFinite(price) || !Number.isFinite(qty) || price <= 0 || qty <= 0) {
            return null;
        }
        return price * qty;
    }, [formEntryPrice, formQuantity]);

    const filteredHistoricalSymbols = React.useMemo(() => {
        if (!cleanSymbol) return uniqueHistoricalSymbols;
        return uniqueHistoricalSymbols.filter((sym) => {
            const label = (SYMBOL_NAMES[sym] || "").toUpperCase();
            return sym.toUpperCase().includes(cleanSymbol) || label.includes(cleanSymbol);
        });
    }, [uniqueHistoricalSymbols, cleanSymbol, SYMBOL_NAMES]);

    const filteredPopularSymbols = React.useMemo(() => {
        if (!cleanSymbol) return POPULAR_SYMBOLS;
        return POPULAR_SYMBOLS.filter(
            ({ symbol, label }) =>
                symbol.toUpperCase().includes(cleanSymbol) ||
                label.toUpperCase().includes(cleanSymbol)
        );
    }, [POPULAR_SYMBOLS, cleanSymbol]);

    const rawTrimmedSymbol = (formSymbol || "").trim();
    const isDescriptiveQuery = /[^\x00-\x7F]|\s/.test(rawTrimmedSymbol);

    const fetchSymbolSuggestions = React.useCallback(async (query: string, mode: "auto" | "ai" = "auto") => {
        const trimmed = query.trim();
        if (trimmed.length < 2) {
            setSmartSuggestions([]);
            setSuggestLoading(false);
            return;
        }

        suggestAbortRef.current?.abort();
        const controller = new AbortController();
        suggestAbortRef.current = controller;
        setSuggestLoading(true);

        try {
            const res = await fetch(
                `/api/symbol-suggest?q=${encodeURIComponent(trimmed)}&mode=${mode}`,
                { signal: controller.signal }
            );
            if (!res.ok) return;
            const data = (await res.json()) as {
                suggestions?: SymbolSuggestion[];
                usedAI?: boolean;
                aiAvailable?: boolean;
            };
            if (controller.signal.aborted) return;
            setSmartSuggestions(Array.isArray(data.suggestions) ? data.suggestions : []);
            setSuggestUsedAI(Boolean(data.usedAI));
            if (typeof data.aiAvailable === "boolean") {
                setSuggestAiAvailable(data.aiAvailable);
            }
        } catch (err) {
            if ((err as Error)?.name === "AbortError") return;
            setSmartSuggestions([]);
        } finally {
            if (!controller.signal.aborted) {
                setSuggestLoading(false);
            }
        }
    }, []);

    React.useEffect(() => {
        if (!symbolPopoverOpen || rawTrimmedSymbol.length < 2) {
            if (rawTrimmedSymbol.length < 2) {
                setSmartSuggestions([]);
                setSuggestUsedAI(false);
                setSuggestLoading(false);
            }
            return;
        }
        const timer = setTimeout(() => {
            void fetchSymbolSuggestions(rawTrimmedSymbol, "auto");
        }, 320);
        return () => {
            clearTimeout(timer);
            suggestAbortRef.current?.abort();
        };
    }, [symbolPopoverOpen, rawTrimmedSymbol, fetchSymbolSuggestions]);

    const displayedSmartSuggestions = React.useMemo(() => {
        const existingVisible = new Set([
            ...filteredHistoricalSymbols.map((s) => s.toUpperCase()),
            ...filteredPopularSymbols.map((p) => p.symbol.toUpperCase()),
        ]);
        return smartSuggestions.filter((item) => !existingVisible.has(item.symbol.toUpperCase()));
    }, [smartSuggestions, filteredHistoricalSymbols, filteredPopularSymbols]);

    type ComboOption = {
        key: string;
        symbol: string;
        label: string;
        price: number | null;
        verified: boolean;
        badge?: string;
        isAI?: boolean;
    };

    const comboOptions = React.useMemo<ComboOption[]>(() => {
        const historical: ComboOption[] = filteredHistoricalSymbols.map((sym) => ({
            key: `hist-${sym}`,
            symbol: sym.toUpperCase(),
            label: SYMBOL_NAMES[sym] || "Historical position",
            price: prices[sym] ?? null,
            verified: (prices[sym] ?? null) !== null,
        }));
        const popular: ComboOption[] = filteredPopularSymbols
            .filter(({ symbol }) => !historical.some((h) => h.symbol === symbol.toUpperCase()))
            .map(({ symbol, label }) => ({
                key: `pop-${symbol}`,
                symbol: symbol.toUpperCase(),
                label,
                price: prices[symbol] ?? null,
                verified: (prices[symbol] ?? null) !== null,
            }));
        const smart: ComboOption[] = displayedSmartSuggestions.map((item) => ({
            key: `smart-${item.symbol}`,
            symbol: item.symbol,
            label: item.name,
            price: item.price,
            verified: item.verified,
            badge: item.source === "ai" ? `AI · ${item.assetType}` : item.assetType,
            isAI: item.source === "ai",
        }));
        return [...historical, ...popular, ...smart];
    }, [filteredHistoricalSymbols, filteredPopularSymbols, displayedSmartSuggestions, SYMBOL_NAMES, prices]);

    React.useEffect(() => {
        setHighlightedIndex(-1);
    }, [rawTrimmedSymbol, comboOptions.length]);

    const handleSelectComboOption = React.useCallback(
        (option: ComboOption) => {
            const canonical = option.symbol.toUpperCase();
            if (option.verified && option.price !== null) {
                if (onAcceptVerifiedSymbol) {
                    onAcceptVerifiedSymbol(canonical, option.price);
                } else {
                    setValidationState("valid");
                    setValidationPrice(option.price);
                }
            }
            setValue("symbolName", canonical, { shouldDirty: true });
            setBypassValidation(false);
            setSymbolPopoverOpen(false);
            setHighlightedIndex(-1);
        },
        [onAcceptVerifiedSymbol, setBypassValidation, setValidationPrice, setValidationState, setValue]
    );

    const matchingActiveTrades = React.useMemo(() => {
        if (editMode || !cleanSymbol || !formPositionType || !trades) return [];
        return trades.filter((t) => {
            const isActive = t.isActiveTrade !== false && (!t.closeDate || t.closeDate === "");
            const symbolMatches = (t.symbolName || "").trim().toUpperCase() === cleanSymbol;
            const typeMatches = (t.positionType || "").toLowerCase() === formPositionType.toLowerCase();
            return isActive && symbolMatches && typeMatches;
        });
    }, [editMode, cleanSymbol, formPositionType, trades]);

    const matchingActiveTrade = matchingActiveTrades.length === 1 ? matchingActiveTrades[0] : null;
    const isMultipleMatching = matchingActiveTrades.length > 1;

    const oppositeActiveTrade = React.useMemo(() => {
        if (editMode || !cleanSymbol || !formPositionType || !trades) return null;
        const oppositeType = formPositionType.toLowerCase() === "buy" ? "sell" : "buy";
        return trades.find((t) => {
            const isActive = t.isActiveTrade !== false && (!t.closeDate || t.closeDate === "");
            const symbolMatches = (t.symbolName || "").trim().toUpperCase() === cleanSymbol;
            const typeMatches = (t.positionType || "").toLowerCase() === oppositeType;
            return isActive && symbolMatches && typeMatches;
        }) || null;
    }, [editMode, cleanSymbol, formPositionType, trades]);

    return (
        <div className="flex flex-col divide-y divide-zinc-200/80">
            {/* Edit Mode Notice: Clarify that this tab is for initial open baseline only */}
            {editMode && existingTrade && existingTrade.isActiveTrade !== false && (!existingTrade.closeDate || existingTrade.closeDate === "") && (
                <div className="pb-4">
                    <div className="bg-amber-50/80 border border-amber-200/80 rounded-lg p-3 text-xs text-amber-900 flex flex-col gap-2">
                        <div className="flex items-start gap-2">
                            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                            <div>
                                <span className="font-semibold text-amber-950">Editing initial open record.</span>{" "}
                                <span className="text-amber-800">Changes here update the initial baseline. To add or reduce size with a timestamped timeline event, use <strong>Adjust position</strong>.</span>
                            </div>
                        </div>
                        {onSelectExistingPosition && (
                            <div className="flex gap-2 ml-6">
                                <button
                                    type="button"
                                    onClick={() => onSelectExistingPosition(existingTrade, "add")}
                                    className="flex cursor-pointer items-center gap-1 rounded bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-emerald-800"
                                >
                                    <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Add to position</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => onSelectExistingPosition(existingTrade, "reduce")}
                                    className="flex cursor-pointer items-center gap-1 rounded bg-amber-800 px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-amber-900"
                                >
                                    <MinusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Reduce position</span>
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Date and Time Section */}
            <div className="pb-5 first:pt-0">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-3">When did you open</h3>
                <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between">
                            <Label htmlFor="open-date" className="text-xs font-medium text-zinc-700">
                                Date
                            </Label>
                            {errors.openDate && (
                                <span className="text-xs text-rose-700">
                                    {errors.openDate.message}
                                </span>
                            )}
                        </div>

                        <Controller
                            name="openDate"
                            control={control}
                            render={({ field }) => (
                                <Popover modal={true} open={openDatePopoverOpen} onOpenChange={setOpenDatePopoverOpen}>
                                    <PopoverTrigger asChild>
                                        <Button
                                            id="open-date"
                                            type="button"
                                            variant="outline"
                                            className="h-9 w-full justify-start text-left font-normal text-sm text-zinc-900 border-zinc-200 hover:bg-zinc-50"
                                        >
                                            <CalendarIcon className="h-4 w-4 text-zinc-500 shrink-0" aria-hidden="true" />
                                            {openDate ? (
                                                <span className="tabular-nums text-zinc-900">{format(openDate, "dd MMM yyyy")}</span>
                                            ) : (
                                                <span className="text-zinc-500">Pick a date</span>
                                            )}
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent align="start">
                                        <Calendar
                                            mode="single"
                                            selected={openDate}
                                            onSelect={(date) => {
                                                setOpenDate(date);
                                                field.onChange(date ? dayjs(date).format("YYYY-MM-DD") : "");
                                                if (date) setOpenDatePopoverOpen(false);
                                            }}
                                            defaultMonth={openDate || new Date()}
                                        />
                                    </PopoverContent>
                                </Popover>
                            )}
                        />
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between">
                            <Label htmlFor="open-time" className="text-xs font-medium text-zinc-700">
                                Time
                            </Label>
                            {errors.openTime ? (
                                <span className="text-xs text-rose-700">
                                    {errors.openTime.message}
                                </span>
                            ) : (
                                <span className="text-xs text-zinc-500">
                                    Optional
                                </span>
                            )}
                        </div>
                        <Input
                            type="time"
                            id="open-time"
                            className="h-9 w-full text-sm tabular-nums border-zinc-200"
                            {...register("openTime")}
                        />
                    </div>
                </div>
            </div>

            {/* Trade Info Section */}
            <div className="py-5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-3">Trade details</h3>
                
                {/* Symbol Name Combo Box */}
                <div className="mb-4">
                    <div className="flex items-center justify-between mb-1.5">
                        <Label htmlFor="symbolName" className="text-xs font-medium text-zinc-700">
                            Symbol
                        </Label>
                        {errors.symbolName && (
                            <span className="text-xs text-rose-700">
                                {errors.symbolName.message}
                            </span>
                        )}
                    </div>
                    <Controller
                        name="symbolName"
                        control={control}
                        render={({ field }) => (
                            <div className="flex flex-col gap-1.5">
                                <div ref={symbolComboRef} className="relative">
                                    <Input
                                        ref={symbolInputRef}
                                        id="symbolName"
                                        role="combobox"
                                        aria-expanded={symbolPopoverOpen}
                                        aria-controls="symbol-listbox"
                                        aria-autocomplete="list"
                                        aria-activedescendant={
                                            highlightedIndex >= 0 && comboOptions[highlightedIndex]
                                                ? `symbol-option-${comboOptions[highlightedIndex].key}`
                                                : undefined
                                        }
                                        value={field.value}
                                        onFocus={() => setSymbolPopoverOpen(true)}
                                        onKeyDown={(e) => {
                                            if (e.key === "Escape" && symbolPopoverOpen) {
                                                e.stopPropagation();
                                                setSymbolPopoverOpen(false);
                                                return;
                                            }
                                            if (e.key === "ArrowDown") {
                                                e.preventDefault();
                                                if (!symbolPopoverOpen) {
                                                    setSymbolPopoverOpen(true);
                                                    return;
                                                }
                                                if (comboOptions.length > 0) {
                                                    setHighlightedIndex((prev) =>
                                                        prev + 1 >= comboOptions.length ? 0 : prev + 1
                                                    );
                                                }
                                                return;
                                            }
                                            if (e.key === "ArrowUp" && symbolPopoverOpen && comboOptions.length > 0) {
                                                e.preventDefault();
                                                setHighlightedIndex((prev) =>
                                                    prev <= 0 ? comboOptions.length - 1 : prev - 1
                                                );
                                                return;
                                            }
                                            if (e.key === "Enter" && symbolPopoverOpen) {
                                                e.preventDefault();
                                                e.stopPropagation();
                                                if (comboOptions.length > 0) {
                                                    const chosen =
                                                        highlightedIndex >= 0 && comboOptions[highlightedIndex]
                                                            ? comboOptions[highlightedIndex]
                                                            : comboOptions[0];
                                                    handleSelectComboOption(chosen);
                                                }
                                            }
                                        }}
                                        onChange={(e) => {
                                            const raw = e.target.value;
                                            const nextVal = /^[A-Za-z0-9.^=-]+$/.test(raw) ? raw.toUpperCase() : raw;
                                            field.onChange(nextVal);
                                            setBypassValidation(false);
                                            setSuggestUsedAI(false);
                                            setSymbolPopoverOpen(true);
                                        }}
                                        placeholder="Search symbol, company, or Chinese name (e.g., AAPL, 比特币)"
                                        type="text"
                                        spellCheck={false}
                                        autoComplete="off"
                                        className={`h-9 w-full text-sm pr-16 border-zinc-200 placeholder:normal-case placeholder:font-normal placeholder:tracking-normal placeholder:text-zinc-500 ${
                                            isDescriptiveQuery ? "font-normal text-zinc-900" : "font-semibold uppercase tracking-wide"
                                        }`}
                                    />
                                    <div className="absolute inset-y-0 right-1.5 flex items-center gap-0.5">
                                        {field.value && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setValue("symbolName", "", { shouldDirty: true });
                                                    setValidationState("idle");
                                                    setValidationPrice(undefined);
                                                    setBypassValidation(false);
                                                    setSmartSuggestions([]);
                                                    setSuggestUsedAI(false);
                                                    setSymbolPopoverOpen(true);
                                                    symbolInputRef.current?.focus();
                                                }}
                                                aria-label="Clear symbol"
                                                className="inline-flex h-7 w-7 items-center justify-center rounded text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 transition-colors"
                                            >
                                                <X className="h-3.5 w-3.5" aria-hidden="true" />
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => setSymbolPopoverOpen((prev) => !prev)}
                                            aria-label={symbolPopoverOpen ? "Close symbol suggestions" : "Open symbol suggestions"}
                                            className="inline-flex h-7 w-7 items-center justify-center rounded text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 transition-colors"
                                        >
                                            <ChevronDown className={`h-4 w-4 transition-transform duration-150 ${symbolPopoverOpen ? "rotate-180" : ""}`} aria-hidden="true" />
                                        </button>
                                    </div>

                                    {symbolPopoverOpen && (
                                        <div
                                            id="symbol-listbox"
                                            role="listbox"
                                            className="absolute left-0 right-0 top-full z-30 mt-1 max-h-64 overflow-y-auto overscroll-contain rounded-lg border border-zinc-200 bg-white py-1 shadow-lg"
                                        >
                                            {filteredHistoricalSymbols.length > 0 && (
                                                <>
                                                    <div className="px-3 py-1.5 text-[11px] font-semibold text-zinc-500 bg-zinc-50/80 border-b border-zinc-100">
                                                        Your positions
                                                    </div>
                                                    <div className="flex flex-col">
                                                        {filteredHistoricalSymbols.map((sym) => {
                                                            const optionIdx = comboOptions.findIndex((o) => o.key === `hist-${sym}`);
                                                            const option = comboOptions[optionIdx];
                                                            if (!option) return null;
                                                            const isHighlighted = optionIdx === highlightedIndex;
                                                            return (
                                                                <button
                                                                    key={option.key}
                                                                    id={`symbol-option-${option.key}`}
                                                                    type="button"
                                                                    role="option"
                                                                    aria-selected={cleanSymbol === option.symbol || isHighlighted}
                                                                    onMouseEnter={() => setHighlightedIndex(optionIdx)}
                                                                    onClick={() => handleSelectComboOption(option)}
                                                                    className={`flex items-center justify-between px-3 py-2 text-left transition-colors ${
                                                                        isHighlighted ? "bg-zinc-100" : "hover:bg-zinc-50"
                                                                    }`}
                                                                >
                                                                    <div className="flex flex-col min-w-0">
                                                                        <span className="text-xs font-semibold text-zinc-800">{option.symbol}</span>
                                                                        <span className="text-[11px] text-zinc-500 truncate">{option.label}</span>
                                                                    </div>
                                                                    {option.price !== null && (
                                                                        <span className="text-xs font-semibold text-zinc-600 font-mono tabular-nums">
                                                                            ${option.price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                                        </span>
                                                                    )}
                                                                </button>
                                                            );
                                                        })}
                                                    </div>
                                                </>
                                            )}

                                            {filteredPopularSymbols.length > 0 && (
                                                <>
                                                    <div className={`px-3 py-1.5 text-[11px] font-semibold text-zinc-500 bg-zinc-50/80 ${filteredHistoricalSymbols.length > 0 ? "border-y" : "border-b"} border-zinc-100`}>
                                                        Popular
                                                    </div>
                                                    <div className="flex flex-col">
                                                        {filteredPopularSymbols.map(({ symbol: sym }) => {
                                                            const optionIdx = comboOptions.findIndex((o) => o.key === `pop-${sym}`);
                                                            const option = comboOptions[optionIdx];
                                                            if (!option) return null;
                                                            const isHighlighted = optionIdx === highlightedIndex;
                                                            return (
                                                                <button
                                                                    key={option.key}
                                                                    id={`symbol-option-${option.key}`}
                                                                    type="button"
                                                                    role="option"
                                                                    aria-selected={cleanSymbol === option.symbol || isHighlighted}
                                                                    onMouseEnter={() => setHighlightedIndex(optionIdx)}
                                                                    onClick={() => handleSelectComboOption(option)}
                                                                    className={`flex items-center justify-between px-3 py-2 text-left transition-colors ${
                                                                        isHighlighted ? "bg-zinc-100" : "hover:bg-zinc-50"
                                                                    }`}
                                                                >
                                                                    <div className="flex flex-col min-w-0">
                                                                        <span className="text-xs font-semibold text-zinc-800">{option.symbol}</span>
                                                                        <span className="text-[11px] text-zinc-500 truncate">{option.label}</span>
                                                                    </div>
                                                                    {option.price !== null && (
                                                                        <span className="text-xs font-semibold text-zinc-600 font-mono tabular-nums">
                                                                            ${option.price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                                        </span>
                                                                    )}
                                                                </button>
                                                            );
                                                        })}
                                                    </div>
                                                </>
                                            )}

                                            {(suggestLoading || displayedSmartSuggestions.length > 0) && (
                                                <>
                                                    <div className={`flex items-center justify-between px-3 py-1.5 text-[11px] font-semibold text-zinc-500 bg-zinc-50/80 ${filteredHistoricalSymbols.length > 0 || filteredPopularSymbols.length > 0 ? "border-y" : "border-b"} border-zinc-100`}>
                                                        <span className="inline-flex items-center gap-1">
                                                            <Sparkles className="h-3 w-3 text-zinc-500" aria-hidden="true" />
                                                            Smart matches
                                                        </span>
                                                        {suggestLoading && (
                                                            <RefreshCw className="h-3 w-3 animate-spin text-zinc-400" aria-hidden="true" />
                                                        )}
                                                    </div>
                                                    <div className="flex flex-col">
                                                        {suggestLoading && displayedSmartSuggestions.length === 0 ? (
                                                            <div className="px-3 py-2.5 text-xs text-zinc-500">
                                                                Finding matching Yahoo tickers…
                                                            </div>
                                                        ) : (
                                                            displayedSmartSuggestions.map((item) => {
                                                                const optionIdx = comboOptions.findIndex((o) => o.key === `smart-${item.symbol}`);
                                                                const option = comboOptions[optionIdx];
                                                                if (!option) return null;
                                                                const isHighlighted = optionIdx === highlightedIndex;
                                                                return (
                                                                    <button
                                                                        key={option.key}
                                                                        id={`symbol-option-${option.key}`}
                                                                        type="button"
                                                                        role="option"
                                                                        aria-selected={cleanSymbol === option.symbol || isHighlighted}
                                                                        onMouseEnter={() => setHighlightedIndex(optionIdx)}
                                                                        onClick={() => handleSelectComboOption(option)}
                                                                        className={`flex items-center justify-between gap-2 px-3 py-2 text-left transition-colors ${
                                                                            isHighlighted ? "bg-zinc-100" : "hover:bg-zinc-50"
                                                                        }`}
                                                                    >
                                                                        <div className="flex flex-col min-w-0">
                                                                            <div className="flex items-center gap-1.5">
                                                                                <span className="font-mono text-xs font-semibold text-zinc-900">
                                                                                    {option.symbol}
                                                                                </span>
                                                                                {option.badge && (
                                                                                    <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                                                                        option.isAI
                                                                                            ? "bg-blue-50 text-blue-700 border border-blue-200/80"
                                                                                            : "bg-zinc-100 text-zinc-600"
                                                                                    }`}>
                                                                                        {option.badge}
                                                                                    </span>
                                                                                )}
                                                                            </div>
                                                                            <span className="text-[11px] text-zinc-500 truncate">
                                                                                {option.label}
                                                                            </span>
                                                                        </div>
                                                                        {option.verified && option.price !== null ? (
                                                                            <span className="shrink-0 text-xs font-semibold text-zinc-700 font-mono tabular-nums">
                                                                                ${option.price.toLocaleString("en-US", {
                                                                                    minimumFractionDigits: 2,
                                                                                    maximumFractionDigits: option.price < 1 ? 6 : 2,
                                                                                })}
                                                                            </span>
                                                                        ) : (
                                                                            <span className="shrink-0 text-[11px] text-zinc-500">
                                                                                Unverified
                                                                            </span>
                                                                        )}
                                                                    </button>
                                                                );
                                                            })
                                                        )}
                                                    </div>
                                                </>
                                            )}

                                            {comboOptions.length === 0 && !suggestLoading && (
                                                <div className="px-3 py-2.5 text-xs text-zinc-500">
                                                    No direct match for <span className="font-mono font-semibold text-zinc-800">{rawTrimmedSymbol || cleanSymbol}</span>
                                                </div>
                                            )}

                                            {rawTrimmedSymbol.length >= 2 && suggestAiAvailable && !suggestLoading && (!suggestUsedAI || comboOptions.length === 0) && (
                                                <div className="border-t border-zinc-100 px-2 py-1.5 bg-zinc-50/50">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            symbolInputRef.current?.focus();
                                                            void fetchSymbolSuggestions(rawTrimmedSymbol, "ai");
                                                        }}
                                                        className="flex w-full items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 transition-colors"
                                                    >
                                                        <Sparkles className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                                                        <span>Ask AI to guess ticker for “{rawTrimmedSymbol}”</span>
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>

                                {/* REAL-TIME VALIDATION STATUS LABELS */}
                                {validationState !== "idle" && !(symbolPopoverOpen && validationState === "invalid") && (
                                    <div aria-live="polite" className="flex items-center gap-1.5 text-xs mt-0.5">
                                        {validationState === "validating" && (
                                            <>
                                                <RefreshCw className="w-3 h-3 animate-spin text-zinc-400" aria-hidden="true" />
                                                <span className="text-zinc-500">Checking market data…</span>
                                            </>
                                        )}
                                        {validationState === "valid" && (
                                            <>
                                                <span className="text-emerald-700 font-bold" aria-hidden="true">✓</span>
                                                <span className="text-emerald-700 font-medium">
                                                    Valid symbol • Live Price: ${validationPrice?.toLocaleString("en-US", { minimumFractionDigits: 2 })}
                                                </span>
                                            </>
                                        )}
                                        {validationState === "invalid" && (
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <span className="text-rose-700 font-bold" aria-hidden="true">✗</span>
                                                <span className="text-rose-700 font-medium">Symbol not found on Yahoo Finance</span>
                                                {rawTrimmedSymbol.length >= 2 && suggestAiAvailable && (
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setSymbolPopoverOpen(true);
                                                            void fetchSymbolSuggestions(rawTrimmedSymbol, "ai");
                                                        }}
                                                        className="inline-flex items-center gap-1 text-blue-700 hover:text-blue-900 font-semibold transition-colors text-xs"
                                                    >
                                                        <Sparkles className="h-3 w-3" aria-hidden="true" />
                                                        Ask AI
                                                    </button>
                                                )}
                                                {!bypassValidation && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setBypassValidation(true)}
                                                        className="text-zinc-600 hover:text-zinc-900 underline font-semibold transition-colors text-xs"
                                                    >
                                                        Add anyway
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                        {validationState === "invalid" && bypassValidation && (
                                            <>
                                                <span className="text-amber-700 font-bold" aria-hidden="true">⚠</span>
                                                <span className="text-amber-700 font-medium">Bypassed check (market data unavailable)</span>
                                            </>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}
                    />
                </div>

                {/* Position Type */}
                <div className="mb-4">
                    <div className="flex items-center justify-between mb-1.5">
                        <Label className="text-xs font-medium text-zinc-700">Position</Label>
                        {errors.positionType && (
                            <span className="text-xs text-rose-700">
                                {errors.positionType.message}
                            </span>
                        )}
                    </div>
                    <Controller
                        name="positionType"
                        control={control}
                        render={({ field }) => (
                            <div role="radiogroup" aria-label="Position direction" className="grid grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    role="radio"
                                    aria-checked={field.value === "buy"}
                                    onClick={() => setValue("positionType", "buy", { shouldDirty: true })}
                                    className={`h-9 rounded-md text-sm font-medium transition-colors border ${
                                        field.value === "buy"
                                            ? "bg-emerald-50 border-emerald-600 text-emerald-800"
                                            : "bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50"
                                    }`}
                                >
                                    Buy (Long)
                                </button>
                                <button
                                    type="button"
                                    role="radio"
                                    aria-checked={field.value === "sell"}
                                    onClick={() => setValue("positionType", "sell", { shouldDirty: true })}
                                    className={`h-9 rounded-md text-sm font-medium transition-colors border ${
                                        field.value === "sell"
                                            ? "bg-rose-50 border-rose-600 text-rose-800"
                                            : "bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50"
                                    }`}
                                >
                                    Sell (Short)
                                </button>
                            </div>
                        )}
                    />
                </div>

                {/* Single Active Position Detected Card */}
                {matchingActiveTrade && (
                    <div className="mb-4 border border-blue-200/90 bg-blue-50/80 rounded-lg p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-blue-600" aria-hidden="true" />
                                <span className="text-xs font-semibold text-blue-950">
                                    Active Position Detected
                                </span>
                            </div>
                            <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-blue-100/90 text-blue-800 border border-blue-200">
                                {matchingActiveTrade.symbolName} • {matchingActiveTrade.positionType === "buy" ? "Long" : "Short"}
                            </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs bg-white/90 border border-blue-100 rounded-lg p-2.5">
                            <div>
                                <span className="text-zinc-500 block text-[11px]">Current Holding:</span>
                                <span className="font-mono font-bold text-zinc-800 text-sm">
                                    {Number(matchingActiveTrade.quantity || 0).toLocaleString()} units
                                </span>
                            </div>
                            <div>
                                <span className="text-zinc-500 block text-[11px]">Avg Entry (VWAP):</span>
                                <span className="font-mono font-bold text-zinc-800 text-sm">
                                    ${Number(matchingActiveTrade.entryPrice || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                                </span>
                            </div>
                        </div>

                        <p className="text-[11px] text-blue-900 leading-snug">
                            An active position already exists. Select an action below to scale in, scale out, or close this position:
                        </p>

                        <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                            <button
                                type="button"
                                onClick={() => onSelectExistingPosition?.(matchingActiveTrade, "add")}
                                className="py-2 px-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-xs font-semibold flex items-center justify-center gap-1 shadow-xs transition-colors cursor-pointer"
                            >
                                <PlusCircle className="w-3.5 h-3.5" />
                                Add to Pos
                            </button>
                            <button
                                type="button"
                                onClick={() => onSelectExistingPosition?.(matchingActiveTrade, "reduce")}
                                className="py-2 px-2 bg-amber-600 hover:bg-amber-700 text-white rounded-md text-xs font-semibold flex items-center justify-center gap-1 shadow-xs transition-colors cursor-pointer"
                            >
                                <MinusCircle className="w-3.5 h-3.5" />
                                Reduce Pos
                            </button>
                            <button
                                type="button"
                                onClick={() => onSelectExistingPosition?.(matchingActiveTrade, "close")}
                                className="py-2 px-2 bg-rose-600 hover:bg-rose-700 text-white rounded-md text-xs font-semibold flex items-center justify-center gap-1 shadow-xs transition-colors cursor-pointer"
                            >
                                <XCircle className="w-3.5 h-3.5" />
                                Close Pos
                            </button>
                        </div>
                    </div>
                )}

                {/* Multiple Active Positions (Legacy Duplicates) Warning Card */}
                {isMultipleMatching && (
                    <div className="mb-4 border border-amber-300 bg-amber-50 rounded-xl p-3.5 space-y-2 shadow-xs text-amber-950">
                        <div className="flex items-center gap-2">
                            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" aria-hidden="true" />
                            <span className="text-xs font-bold uppercase tracking-wide">
                                Multiple Open Positions Detected ({matchingActiveTrades.length} records)
                            </span>
                        </div>
                        <p className="text-xs text-amber-800 leading-snug">
                            Choose an existing lot for <strong>{cleanSymbol} {formPositionType === "buy" ? "Long" : "Short"}</strong>. Each action affects only that lot.
                        </p>
                        <div className="space-y-2">
                            {matchingActiveTrades.map((trade, index) => (
                                <div key={trade.id} className="rounded-md border border-amber-200 bg-white p-2 text-xs text-zinc-700">
                                    <p className="font-medium">Lot {index + 1} · {dayjs(trade.openDate).format("DD MMM YYYY")} · {Number(trade.quantity || 0).toLocaleString()} units @ ${Number(trade.entryPrice || 0).toLocaleString("en-US", { maximumFractionDigits: 6 })}</p>
                                    <div className="mt-2 flex gap-2">
                                        {(["add", "reduce", "close"] as const).map((mode) => (
                                            <button key={mode} type="button" onClick={() => onSelectExistingPosition?.(trade, mode)} className="rounded border border-zinc-200 px-2 py-1 capitalize hover:bg-zinc-100">{mode}</button>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Opposite Direction (Hedge) Position Notice */}
                {oppositeActiveTrade && matchingActiveTrades.length === 0 && (
                    <div className="mb-4 flex items-start gap-2 p-2.5 rounded-lg border border-purple-200 bg-purple-50/70 text-purple-900 text-xs">
                        <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-purple-600" aria-hidden="true" />
                        <div>
                            <p className="font-semibold">Hedge Position Notice</p>
                            <p className="mt-0.5 text-purple-800 leading-snug">
                                You currently hold an active <strong className="font-mono">{oppositeActiveTrade.symbolName} {oppositeActiveTrade.positionType === "buy" ? "Long" : "Short"}</strong> position ({Number(oppositeActiveTrade.quantity || 0).toLocaleString()} units). Submitting this will establish an independent <strong className="font-mono">{formPositionType === "buy" ? "Long" : "Short"}</strong> hedge position.
                            </p>
                        </div>
                    </div>
                )}

                {/* Entry Price and Quantity */}
                <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between">
                            <Label htmlFor="entryPrice" className="text-xs font-medium text-zinc-700">
                                Entry price
                            </Label>
                            {errors.entryPrice && (
                                <span className="text-xs text-rose-700">
                                    {errors.entryPrice.message}
                                </span>
                            )}
                        </div>
                        <div className="relative">
                            <span
                                className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm font-mono text-zinc-500"
                                aria-hidden="true"
                            >
                                $
                            </span>
                            <Input
                                type="number"
                                inputMode="decimal"
                                id="entryPrice"
                                min="0"
                                step="any"
                                placeholder="0.00"
                                className="h-9 w-full pl-7 text-sm font-mono tabular-nums border-zinc-200 placeholder:text-zinc-500"
                                {...register("entryPrice")}
                            />
                        </div>
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between">
                            <Label htmlFor="quantity" className="text-xs font-medium text-zinc-700">
                                Quantity
                            </Label>
                            {errors.quantity && (
                                <span className="text-xs text-rose-700">
                                    {errors.quantity.message}
                                </span>
                            )}
                        </div>
                        <Input
                            type="number"
                            inputMode="decimal"
                            id="quantity"
                            min="0"
                            step="any"
                            placeholder="0"
                            className="h-9 w-full text-sm font-mono tabular-nums border-zinc-200 placeholder:text-zinc-500"
                            {...register("quantity")}
                        />
                    </div>
                </div>

                {positionCost !== null && (
                    <div className="mt-2.5 flex items-center justify-between rounded-md bg-zinc-50 px-3 py-1.5 text-xs border border-zinc-200/70">
                        <span className="text-zinc-500">Position cost</span>
                        <span className="font-mono font-medium tabular-nums text-zinc-900">
                            ${positionCost.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                    </div>
                )}
            </div>

            {/* Notes Section */}
            <div className="py-5">
                {!editMode ? (
                    <div>
                        <div className="flex items-center justify-between mb-1.5">
                            <Label htmlFor="notes" className="text-xs font-medium text-zinc-700">
                                Notes
                            </Label>
                            <span className="text-xs text-zinc-500">
                                Optional
                            </span>
                        </div>
                        <textarea
                            id="notes"
                            rows={2}
                            placeholder="Add any notes about this trade…"
                            className="w-full rounded-md border border-zinc-200 px-3 py-2 resize-none text-sm placeholder:text-zinc-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 focus-visible:border-zinc-400 transition-colors"
                            {...register("notes")}
                        />
                    </div>
                ) : (
                    <div className="border border-dashed border-zinc-200 rounded-lg p-3.5 text-center text-xs text-zinc-500 bg-zinc-50">
                        Trade updates, execution logs, and thesis notes are managed in the dedicated <strong className="text-zinc-700 font-semibold">Notes tab</strong> at the top of this panel.
                    </div>
                )}
            </div>

            {/* Custom Fields Section */}
            <div className="pt-4 pb-1">
                <CustomFieldsSection
                    form={form}
                    fieldKey="openOtherDetails"
                    userFieldNames={userFieldNames}
                    onFieldNamesChange={onFieldNamesChange}
                    title="Custom fields"
                />
            </div>
        </div>
    );
};
