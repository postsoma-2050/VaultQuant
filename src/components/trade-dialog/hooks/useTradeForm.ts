"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { v4 as uuidv4 } from "uuid";
import dayjs from "dayjs";
import { useRouter } from "next/navigation";

import { newTradeFormSchema } from "@/zodSchema/schema";
import { createNewTradeRecord, updateTradeRecord, adjustTradePosition } from "@/server/actions/trades";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import {
    setMonthViewSummary,
    setTotalOfParticularYearSummary,
    setYearViewSummary,
    updateListOfTrades,
    updateTradeDetailsForEachDay,
    updateTradeInList,
} from "@/redux/slices/tradeRecordsSlice";
import { setIsDialogOpen } from "@/redux/slices/calendarSlice";
import { updateTradeInFilteredList } from "@/redux/slices/historyPageSlice";
import { Trades } from "@/types";
import { normalizeYahooTicker } from "@/features/symbols/symbolSuggest";
import { getAllTradeRecords } from "@/server/actions/trades";

interface UseTradeFormProps {
    editMode?: boolean;
    existingTrade?: Trades;
    day?: dayjs.Dayjs | undefined;
    onRequestClose?: () => void;
}

function recoverInitialBaseline(trade: Trades): { quantity: string; entryPrice: string } {
    const events = trade.closeEvents || [];
    const storedQty = Number(trade.openOtherDetails?.initialQty);
    const storedPrice = Number(trade.openOtherDetails?.initialEntryPrice);
    if (Number.isFinite(storedQty) && storedQty > 0 && Number.isFinite(storedPrice) && storedPrice >= 0) {
        return { quantity: String(storedQty), entryPrice: String(storedPrice) };
    }
    if (events.length === 0) {
        return { quantity: trade.quantity || "", entryPrice: trade.entryPrice || "" };
    }
    let qty = Number(trade.quantity) || 0;
    let price = Number(trade.entryPrice) || 0;
    const sorted = [...events].sort((a, b) =>
        `${(a.date || "").split("T")[0]} ${a.time || "00:00"}`.localeCompare(
            `${(b.date || "").split("T")[0]} ${b.time || "00:00"}`
        )
    );
    for (const ev of sorted.reverse()) {
        const qChange =
            ev.quantityChange !== undefined
                ? Number(ev.quantityChange)
                : ev.quantitySold !== undefined
                ? -Math.abs(Number(ev.quantitySold))
                : 0;
        const evPrice = Number(ev.price ?? ev.sellPrice ?? 0);
        if (qChange > 0) {
            const prevQty = qty - qChange;
            if (prevQty > 0.000001) {
                price = (price * qty - evPrice * qChange) / prevQty;
            }
            qty = prevQty;
        } else if (qChange < 0) {
            qty += Math.abs(qChange);
        }
    }
    return {
        quantity: qty > 0.000001 ? String(Number(qty.toFixed(8))) : trade.quantity || "",
        entryPrice: Number.isFinite(price) && price > 0 ? String(Number(price.toFixed(10))) : trade.entryPrice || "",
    };
}

export const useTradeForm = ({ editMode = false, existingTrade, day, onRequestClose }: UseTradeFormProps) => {
    const recoveredBaseline = editMode && existingTrade ? recoverInitialBaseline(existingTrade) : null;
    const [openDate, setOpenDate] = useState<Date | undefined>(() => {
        if (editMode && existingTrade?.openDate) return new Date(existingTrade.openDate);
        if (day && !editMode) return day.toDate();
        return undefined;
    });
    const [closeDate, setCloseDate] = useState<Date | undefined>(() =>
        editMode && existingTrade?.closeDate ? new Date(existingTrade.closeDate) : undefined
    );
    const [symbolLabels, setSymbolLabels] = useState<string[]>([]);
    const [submittingTrade, setSubmittingTrade] = useState(false);
    const [selectedStrategyId, setSelectedStrategyId] = useState<string>("");
    const [checkedOpenRules, setCheckedOpenRules] = useState<string[]>([]);
    const [checkedCloseRules, setCheckedCloseRules] = useState<string[]>([]);
    const [validationState, setValidationState] = useState<"idle" | "validating" | "valid" | "invalid">("idle");
    const [validationPrice, setValidationPrice] = useState<number | undefined>(undefined);
    const [bypassValidation, setBypassValidation] = useState(editMode);
    const preVerifiedRef = useRef<{ symbol: string; price: number } | null>(null);

    const acceptVerifiedSymbol = useCallback((symbol: string, price: number) => {
        preVerifiedRef.current = { symbol: normalizeYahooTicker(symbol), price };
        setValidationState("valid");
        setValidationPrice(price);
        setBypassValidation(false);
    }, []);

    const router = useRouter();
    const dispatch = useAppDispatch();
    const trades = useAppSelector((state) => state.tradeRecords.listOfTrades);
    const { strategies: localStrategies } = useAppSelector((state) => state.strategies);

    const form = useForm<z.infer<typeof newTradeFormSchema>>({
        resolver: zodResolver(newTradeFormSchema),
        defaultValues: editMode && existingTrade ? {
            positionType: existingTrade.positionType || "buy",
            openDate: existingTrade.openDate,
            openTime: existingTrade.openTime || "12:30",
            closeDate: existingTrade.closeDate || "",
            closeTime: existingTrade.closeTime || "",
            isActiveTrade: existingTrade.isActiveTrade ?? true,
            deposit: existingTrade.deposit || "",
            instrumentName: existingTrade.instrumentName || "",
            symbolName: existingTrade.symbolName || "",
            entryPrice: recoveredBaseline?.entryPrice ?? existingTrade.entryPrice ?? "",
            totalCost: existingTrade.totalCost || "",
            quantity: recoveredBaseline?.quantity ?? existingTrade.quantity ?? "",
            sellPrice: existingTrade.sellPrice || "",
            quantitySold: existingTrade.quantitySold || "",
            strategyName: existingTrade.strategyName || "",
            strategyId: existingTrade.strategyId || null,
            appliedOpenRules: existingTrade.appliedOpenRules || [],
            appliedCloseRules: existingTrade.appliedCloseRules || [],
            closeEvents: existingTrade.closeEvents || [],
            openOtherDetails: existingTrade.openOtherDetails || {},
            closeOtherDetails: existingTrade.closeOtherDetails || {},
            result: existingTrade.result || "",
            notes: existingTrade.notes || "",
            rating: existingTrade.rating || 0,
        } : {
            positionType: "buy",
            openDate: day && !editMode ? day.format("YYYY-MM-DD") : undefined,
            openTime: dayjs().format("HH:mm"),
            closeDate: "",
            closeTime: "",
            isActiveTrade: true,
            deposit: "",
            instrumentName: "",
            symbolName: "",
            entryPrice: "",
            totalCost: "",
            quantity: "",
            sellPrice: "",
            quantitySold: "",
            strategyName: "",
            strategyId: null,
            appliedOpenRules: [],
            appliedCloseRules: [],
            closeEvents: [],
            openOtherDetails: {},
            closeOtherDetails: {},
            result: "",
            notes: "",
            rating: 0,
        },
    });

    const handleOpenRuleToggle = (ruleId: string, rule: unknown) => {
        const updatedCheckedRules = checkedOpenRules.includes(ruleId)
            ? checkedOpenRules.filter(id => id !== ruleId)
            : [...checkedOpenRules, ruleId];

        setCheckedOpenRules(updatedCheckedRules);

        // Mark parameter as intentionally unused
        void rule;

        const selectedStrategy = localStrategies.find(s => s.id === selectedStrategyId);
        if (selectedStrategy) {
            const appliedRules = selectedStrategy.openPositionRules
                .filter(r => updatedCheckedRules.includes(r.id))
                .map(r => ({ ...r, satisfied: true }));
            form.setValue("appliedOpenRules", appliedRules);
        }
    };

    const handleCloseRuleToggle = (ruleId: string, rule: unknown) => {
        const updatedCheckedRules = checkedCloseRules.includes(ruleId)
            ? checkedCloseRules.filter(id => id !== ruleId)
            : [...checkedCloseRules, ruleId];

        setCheckedCloseRules(updatedCheckedRules);

        // Mark parameter as intentionally unused
        void rule;

        const selectedStrategy = localStrategies.find(s => s.id === selectedStrategyId);
        if (selectedStrategy) {
            const appliedRules = selectedStrategy.closePositionRules
                .filter(r => updatedCheckedRules.includes(r.id))
                .map(r => ({ ...r, satisfied: true }));
            form.setValue("appliedCloseRules", appliedRules);
        }
    };

    const handleStrategyChange = (value: string) => {
        const cleanId = value === "none" ? "" : value;
        const selectedStrategy = cleanId ? localStrategies.find(s => s.id === cleanId) : undefined;
        const strategyId = selectedStrategy?.id || "";
        const strategyName = selectedStrategy?.strategyName || "";

        setSelectedStrategyId(strategyId);
        form.setValue("strategyId", strategyId || null);
        form.setValue("strategyName", strategyName);
        // Reset checked rules when strategy changes
        setCheckedOpenRules([]);
        setCheckedCloseRules([]);
        form.setValue("appliedOpenRules", []);
        form.setValue("appliedCloseRules", []);
    };

    // Submit handler
    const onSubmit = async (tradeData: z.infer<typeof newTradeFormSchema>) => {
        setSubmittingTrade(true);

        // Normalize open/close fields
        const hasCloseDate = Boolean(tradeData.closeDate && tradeData.closeDate.trim() !== "");
        const baseData = {
            ...tradeData,
            symbolName: normalizeYahooTicker(tradeData.symbolName),
            openTime: tradeData.openTime?.trim() || dayjs().format("HH:mm"),
        };
        if (hasCloseDate && (!baseData.closeTime || baseData.closeTime.trim() === "")) {
            baseData.closeTime = dayjs().format("HH:mm");
        }

        // Require result (and exit price when closing an active trade) if closeDate is provided
        if (hasCloseDate) {
            if (editMode && existingTrade && !existingTrade.closeDate) {
                const exitPriceNum = Number(baseData.sellPrice);
                if (!baseData.sellPrice?.trim() || !Number.isFinite(exitPriceNum) || exitPriceNum <= 0) {
                    toast.error("Please provide an exit price greater than 0 when closing this trade.");
                    setSubmittingTrade(false);
                    return;
                }
            }
            const res = baseData.result?.trim();
            if (!res) {
                toast.error("Please provide a result when setting a close date.");
                setSubmittingTrade(false);
                return;
            }
        }

        // Remaining quantity is the current remaining holding quantity on existingTrade
        const remainingQty = editMode && existingTrade
            ? (Number(existingTrade.quantity) || 0)
            : (Number(baseData.quantity) || 0);
        const currentSoldQty = Number(baseData.quantitySold) || 0;

        // Determine if this is a partial close
        const isPartialClose = editMode && existingTrade && hasCloseDate && currentSoldQty > 0 && currentSoldQty < remainingQty;

        try {
            let result;
            if (editMode && existingTrade) {
                if (hasCloseDate && !existingTrade.closeDate) {
                    // Unified adjust position path for closing/reducing
                    const adjustQty = isPartialClose ? -currentSoldQty : -remainingQty;
                    const adjustData = {
                        adjustQty: String(adjustQty),
                        adjustPrice: baseData.sellPrice || "0",
                        adjustDate: baseData.closeDate || "",
                        adjustTime: baseData.closeTime || dayjs().format("HH:mm"),
                    };

                    const { notes, ...extraFields } = baseData;
                    void notes;
                    result = await adjustTradePosition(existingTrade.id, adjustData, extraFields as unknown as Partial<Trades>);

                    if (result?.error) {
                        toast.error(result.message || "There was an error closing/adjusting your trade!");
                        setSubmittingTrade(false);
                        return;
                    }

                    if (result?.updatedTrade) {
                        // Calculate differences for Redux state updates
                        const oldResult = Number(existingTrade.result) || 0;
                        const newResult = Number(result.updatedTrade.result) || 0;
                        const resultDifference = newResult - oldResult;

                        // Only update statistics if trade has been closed
                        if (result.updatedTrade.closeDate) {
                            const [stringDay, month, year] = new Date(result.updatedTrade.closeDate)
                                .toLocaleDateString("en-GB")
                                .split("/");
                            const numericMonth = parseInt(month, 10);
                            const convertedMonthView = `${stringDay}-${month}-${year}`;
                            const convertedYearView = `${numericMonth}-${year}`;

                            if (resultDifference !== 0) {
                                dispatch(setMonthViewSummary({
                                    month: convertedMonthView,
                                    value: resultDifference,
                                }));
                                dispatch(setYearViewSummary({
                                    year: convertedYearView,
                                    value: resultDifference,
                                }));
                                dispatch(setTotalOfParticularYearSummary({
                                    year: year,
                                    value: resultDifference,
                                }));
                            }
                        }

                        // Preserving latest notes
                        const tradeForRedux = {
                            ...result.updatedTrade,
                            notes: result.updatedTrade.notes ?? existingTrade.notes,
                        };

                        dispatch(updateTradeInList(tradeForRedux));
                        dispatch(updateTradeInFilteredList(tradeForRedux));
                    }

                    toast.success(isPartialClose ? `Partial close recorded! ${remainingQty - currentSoldQty} units remaining.` : "Trade closed successfully!");
                } else {
                    // Existing closed trades or simple open trade edits update their record directly
                    const updatePayload = !existingTrade.closeEvents?.length
                        ? {
                            ...baseData,
                            isActiveTrade: !hasCloseDate,
                            ...(hasCloseDate ? {} : { closeDate: "", closeTime: "", sellPrice: "", quantitySold: "", result: "" }),
                        }
                        : baseData;
                    result = await updateTradeRecord(updatePayload, existingTrade.id);

                    if (result?.error) {
                        toast.error(result.message || "There was an error updating your trade!");
                        setSubmittingTrade(false);
                        return;
                    }

                    const records = await getAllTradeRecords();
                    const tradeForRedux = records.find((trade) => trade.id === existingTrade.id);
                    if (!tradeForRedux) throw new Error("The saved trade could not be refreshed.");
                    dispatch(updateTradeInList(tradeForRedux));
                    dispatch(updateTradeInFilteredList(tradeForRedux));
                    toast.success("Trade updated successfully!");
                }

                // Refresh server data to sync across all pages
                router.refresh();
            } else {
                const customId = uuidv4();
                const updatedTradeData = {
                    ...baseData,
                    isActiveTrade: !baseData.closeDate || baseData.closeDate === ""
                };
                result = await createNewTradeRecord(updatedTradeData, customId);

                if (result?.error) {
                    toast.error(result.message || "There was an error saving your trade!");
                    return;
                }

                // Only update statistics if trade has a closeDate (is closed)
                if (updatedTradeData.closeDate && updatedTradeData.closeDate !== "") {
                    const [stringDay, month, year] = new Date(updatedTradeData.closeDate)
                        .toLocaleDateString("en-GB")
                        .split("/");
                    const numericMonth = parseInt(month, 10);
                    const convertedMonthView = `${stringDay}-${month}-${year}`;
                    const convertedYearView = `${numericMonth}-${year}`;

                    // Guard against undefined results before dispatching
                    const resultValue = Number(updatedTradeData.result);
                    if (!isNaN(resultValue)) {
                        dispatch(setMonthViewSummary({
                            month: convertedMonthView,
                            value: resultValue,
                        }));
                        dispatch(setYearViewSummary({
                            year: convertedYearView,
                            value: resultValue,
                        }));
                        dispatch(setTotalOfParticularYearSummary({
                            year: year,
                            value: resultValue,
                        }));
                        dispatch(updateTradeDetailsForEachDay({
                            date: convertedMonthView,
                            result: resultValue,
                            value: 1,
                        }));
                    }
                }

                // Always update the trade list (for both open and closed trades)
                const normalizedNotes =
                    updatedTradeData.notes && updatedTradeData.notes.trim() !== ""
                        ? (() => {
                            try {
                                JSON.parse(updatedTradeData.notes);
                                return updatedTradeData.notes;
                            } catch {
                                return JSON.stringify([{
                                    id: uuidv4(),
                                    createdAt: new Date().toISOString(),
                                    text: updatedTradeData.notes,
                                    category: "general",
                                }]);
                            }
                        })()
                        : updatedTradeData.notes;
                dispatch(updateListOfTrades({
                    id: customId,
                    ...updatedTradeData,
                    notes: normalizedNotes,
                }));

                // Refresh server data to sync across all pages
                router.refresh();

                toast.success("A new record has been created!");
            }

            // Close dialog: close calendar dialog via Redux, and optionally parent-controlled dialog via callback
            const dayKey = day !== undefined ? day.format("DD-MM-YYYY") : "any";
            dispatch(setIsDialogOpen({ key: dayKey, value: false }));
            if (onRequestClose) {
                onRequestClose();
            }
        } catch {
            toast.error("An unexpected error occurred!");
        } finally {
            setSubmittingTrade(false);
        }
    };

    const symbolName = form.watch("symbolName");

    // Debounced real-time validation of Yahoo Finance symbol availability
    useEffect(() => {
        const trimmed = symbolName?.trim() || "";
        if (!trimmed) {
            setValidationState("idle");
            setValidationPrice(undefined);
            setBypassValidation(false);
            return;
        }

        if (/[^\x00-\x7F]|\s/.test(trimmed)) {
            setValidationState("idle");
            setValidationPrice(undefined);
            return;
        }

        const canonical = normalizeYahooTicker(trimmed);
        if (preVerifiedRef.current && preVerifiedRef.current.symbol === canonical) {
            setValidationState("valid");
            setValidationPrice(preVerifiedRef.current.price);
            preVerifiedRef.current = null;
            return;
        }

        if (editMode && trimmed.toUpperCase() === (existingTrade?.symbolName || "").trim().toUpperCase()) {
            setBypassValidation(true);
        }

        const controller = new AbortController();
        setValidationState("validating");
        setValidationPrice(undefined);

        const debounceTimer = setTimeout(async () => {
            try {
                const res = await fetch(`/api/market-price?symbols=${encodeURIComponent(trimmed)}`, {
                    signal: controller.signal,
                });
                if (!res.ok) {
                    setValidationState("invalid");
                    return;
                }
                const json = await res.json();
                const price = json[trimmed] ?? json[trimmed.toUpperCase()];
                if (price !== undefined && price !== null && Number(price) > 0) {
                    setValidationState("valid");
                    setValidationPrice(Number(price));
                } else {
                    setValidationState("invalid");
                }
            } catch (err) {
                if ((err as Error)?.name === "AbortError") return;
                setValidationState("invalid");
            }
        }, 500);

        return () => {
            clearTimeout(debounceTimer);
            controller.abort();
        };
    }, [symbolName, editMode, existingTrade?.symbolName]);

    // Effects
    const dayKey = day && !editMode ? day.format("YYYY-MM-DD") : undefined;

    useEffect(() => {
        if (dayKey && !editMode && day) {
            const currentOpenDate = form.getValues("openDate");
            if (!currentOpenDate) {
                form.setValue("openDate", dayKey, { shouldDirty: false });
                setOpenDate(day.toDate());
            }
        }
    }, [dayKey, day, editMode, form]);

    useEffect(() => {
        if (trades) {
            setSymbolLabels([
                ...new Set(
                    trades
                        .map(t => t.symbolName?.trim())
                        .filter((s): s is string => typeof s === "string" && s.trim() !== "")
                ),
            ])
        }
    }, [trades]);

    // Initialize edit mode data
    useEffect(() => {
        if (editMode && existingTrade) {
            // Set strategy ID and rules if trade has strategy
            if (existingTrade.strategyId) {
                setSelectedStrategyId(existingTrade.strategyId);
                form.setValue("strategyId", existingTrade.strategyId);
                // Set checked rules based on satisfied applied rules
                if (existingTrade.appliedOpenRules) {
                    setCheckedOpenRules(
                        existingTrade.appliedOpenRules
                            .filter(rule => rule.satisfied !== false)
                            .map(rule => rule.id)
                    );
                }
                if (existingTrade.appliedCloseRules) {
                    setCheckedCloseRules(
                        existingTrade.appliedCloseRules
                            .filter(rule => rule.satisfied !== false)
                            .map(rule => rule.id)
                    );
                }
            } else {
                setSelectedStrategyId("");
                form.setValue("strategyId", null);
                form.setValue("strategyName", "");
                setCheckedOpenRules([]);
                setCheckedCloseRules([]);
            }

            // Set dates for date pickers
            if (existingTrade.openDate) {
                setOpenDate(new Date(existingTrade.openDate));
            }
            if (existingTrade.closeDate) {
                setCloseDate(new Date(existingTrade.closeDate));
            }
        }
    }, [editMode, existingTrade, form]);

    return {
        // Form
        form,
        onSubmit,
        submittingTrade,

        // Symbol Validation
        validationState,
        setValidationState,
        validationPrice,
        setValidationPrice,
        bypassValidation,
        setBypassValidation,
        acceptVerifiedSymbol,

        // Dates
        openDate,
        setOpenDate,
        closeDate,
        setCloseDate,

        // Instruments
        symbolLabels,

        // Strategy
        selectedStrategyId,
        localStrategies,
        handleStrategyChange,

        // Rules
        checkedOpenRules,
        checkedCloseRules,
        handleOpenRuleToggle,
        handleCloseRuleToggle,

        // Form values
        rating: form.watch("rating"),

        // Mode & live remaining state
        editMode,
        remainingQuantity: Number(existingTrade?.quantity) || 0,
        currentAvgEntryPrice: Number(existingTrade?.entryPrice) || 0,
    };
};
