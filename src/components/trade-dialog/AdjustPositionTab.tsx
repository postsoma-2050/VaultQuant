"use client";

import { useState, useEffect, useMemo, useCallback } from "react";
import { format } from "date-fns";
import { CalendarIcon, Info, ArrowLeft, PlusCircle, MinusCircle, XCircle } from "lucide-react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import dayjs from "dayjs";
import { useRouter } from "next/navigation";

import { Trades } from "@/types";
import { adjustTradePosition } from "@/server/actions/trades";
import { useAppDispatch } from "@/redux/store";
import { updateTradeInList } from "@/redux/slices/tradeRecordsSlice";
import { updateTradeInFilteredList } from "@/redux/slices/historyPageSlice";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { Calendar } from "../ui/calendar";
import { Button } from "../ui/button";
import { Label } from "../ui/label";
import { Input } from "../ui/input";
import { CustomButton } from "../CustomButton";
import { DialogClose, DialogHeader, DialogTitle, DialogDescription } from "../ui/dialog";

const adjustPositionClientSchema = z.object({
    adjustQty: z
        .string()
        .min(1, { message: "Quantity is required." })
        .refine((val) => {
            const num = Number(val);
            return Number.isFinite(num) && num > 0;
        }, {
            message: "Quantity must be positive.",
        }),
    adjustPrice: z
        .string()
        .min(1, { message: "Price is required." })
        .refine((val) => {
            return /^[0-9]+(\.[0-9]+)?$/.test(val) && Number(val) > 0;
        }, {
            message: "Price must be greater than 0.",
        }),
    adjustDate: z.string().min(1, { message: "Adjustment date is required." }),
    adjustTime: z.string().min(1, { message: "Adjustment time is required." }),
});

interface AdjustPositionTabProps {
    existingTrade: Trades;
    onRequestClose?: () => void;
    prefilledQtyChange?: number;
    initialAdjustMode?: "add" | "reduce" | "close";
    onBackToNewTrade?: () => void;
    backLabel?: string;
}

const formatQty = (qty: number | string): string => {
    const num = Number(qty);
    if (isNaN(num)) return "0";
    return Number(num.toPrecision(8)).toString();
};

const formatPrice = (price: number | string): string => {
    const num = Number(price);
    if (isNaN(num)) return "0";
    if (Math.abs(num) >= 1) {
        return num.toLocaleString("en-US", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 4,
        });
    }
    return num.toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 6,
    });
};

export const AdjustPositionTab = ({
    existingTrade,
    onRequestClose,
    prefilledQtyChange,
    initialAdjustMode,
    onBackToNewTrade,
    backLabel = "Back to New Trade",
}: AdjustPositionTabProps) => {
    const router = useRouter();
    const dispatch = useAppDispatch();
    const [submitting, setSubmitting] = useState(false);
    const [adjustDateVal, setAdjustDateVal] = useState<Date>(new Date());
    const [datePopoverOpen, setDatePopoverOpen] = useState(false);
    
    const getInitialMode = (): "add" | "reduce" | "close" => {
        if (initialAdjustMode) return initialAdjustMode;
        if (prefilledQtyChange) {
            return prefilledQtyChange < 0 ? "reduce" : "add";
        }
        return "add";
    };

    const [mode, setMode] = useState<"add" | "reduce" | "close">(getInitialMode());

    const originalQty = useMemo(() => Number(existingTrade.quantity) || 0, [existingTrade.quantity]);
    const currentPrice = useMemo(() => Number(existingTrade.entryPrice) || 0, [existingTrade.entryPrice]);
    const isBuy = existingTrade.positionType === "buy";

    const form = useForm<z.infer<typeof adjustPositionClientSchema>>({
        resolver: zodResolver(adjustPositionClientSchema),
        defaultValues: {
            adjustQty: mode === "close" ? String(originalQty) : (prefilledQtyChange ? String(Math.abs(prefilledQtyChange)) : ""),
            adjustPrice: "",
            adjustDate: dayjs().format("YYYY-MM-DD"),
            adjustTime: dayjs().format("HH:mm"),
        },
    });

    const { register, control, handleSubmit, formState: { errors }, watch, setValue } = form;

    const adjustQtyValue = watch("adjustQty");
    const adjustPriceValue = watch("adjustPrice");

    const handleModeChange = useCallback((newMode: "add" | "reduce" | "close") => {
        setMode(newMode);
        if (newMode === "close") {
            setValue("adjustQty", String(originalQty), { shouldValidate: true });
        } else if (mode === "close") {
            setValue("adjustQty", "", { shouldValidate: false });
        }
    }, [setValue, originalQty, mode]);

    useEffect(() => {
        if (initialAdjustMode) {
            setMode(initialAdjustMode);
            if (initialAdjustMode === "close") {
                setValue("adjustQty", String(originalQty));
            }
        }
    }, [initialAdjustMode, originalQty, setValue]);

    const handleQuickPercent = (pct: number) => {
        if (pct === 100) {
            handleModeChange("close");
        } else {
            const calculatedQty = Number((originalQty * (pct / 100)).toFixed(8));
            setValue("adjustQty", String(calculatedQty), { shouldValidate: true });
        }
    };

    const adjQty = mode === "close" ? originalQty : (Math.abs(Number(adjustQtyValue)) || 0);
    const signedQty = mode === "add" ? adjQty : -adjQty;
    const adjPrice = Number(adjustPriceValue) || 0;
    const exceedsHolding = mode === "reduce" && adjQty > originalQty + 0.000001;
    const isFullCloseFromReduce = mode === "reduce" && adjQty > 0 && !exceedsHolding && adjQty >= originalQty - 0.000001;

    let previewQty = originalQty;
    let previewPrice = currentPrice;
    let previewPL: number | null = null;
    let previewPLPercent: number | null = null;

    if (adjQty > 0) {
        previewQty = mode === "close" ? 0 : Math.max(0, originalQty + signedQty);
        if (mode === "add") {
            previewPrice = previewQty > 0 ? (currentPrice * originalQty + adjPrice * adjQty) / previewQty : currentPrice;
        } else {
            previewPrice = currentPrice;
            if (adjPrice > 0) {
                previewPL = (adjPrice - currentPrice) * adjQty * (isBuy ? 1 : -1);
                if (currentPrice > 0) {
                    previewPLPercent = ((adjPrice - currentPrice) / currentPrice) * 100 * (isBuy ? 1 : -1);
                }
            }
        }
    }

    const onSubmit = async (data: z.infer<typeof adjustPositionClientSchema>) => {
        setSubmitting(true);
        try {
            const qtyNum = mode === "close" ? originalQty : Math.abs(Number(data.adjustQty));
            
            if (mode !== "add" && qtyNum > originalQty + 0.000001) {
                toast.error(`Cannot reduce more than current position size (${originalQty}).`);
                setSubmitting(false);
                return;
            }

            const isClosing = mode === "close" || qtyNum >= originalQty - 0.000001;
            const finalQtyStr = mode === "add" ? `${qtyNum}` : `-${qtyNum}`;
            const determinedEventType: "add" | "reduce" | "close" = mode === "add" ? "add" : (isClosing ? "close" : "reduce");

            const submitData = {
                ...data,
                adjustQty: finalQtyStr,
                eventType: determinedEventType,
            };

            const result = await adjustTradePosition(existingTrade.id, submitData);
            if (result?.error) {
                toast.error(result.message || "Failed to adjust position. Please check your inputs.");
                return;
            }

            if (result?.updatedTrade) {
                dispatch(updateTradeInList(result.updatedTrade));
                dispatch(updateTradeInFilteredList(result.updatedTrade));
                
                if (determinedEventType === "close") {
                    toast.success(`Trade in ${existingTrade.symbolName} closed.`);
                } else if (determinedEventType === "reduce") {
                    toast.success(`Reduced ${qtyNum} units from ${existingTrade.symbolName}.`);
                } else {
                    toast.success(`Added ${qtyNum} units to ${existingTrade.symbolName}.`);
                }
            }

            router.refresh();
            if (onRequestClose) {
                onRequestClose();
            }
        } catch {
            toast.error("An unexpected error occurred.");
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <form
            onSubmit={handleSubmit(onSubmit)}
            className="flex flex-col flex-1 h-full overflow-hidden pr-1"
        >
            <DialogHeader className="mb-3 shrink-0">
                {onBackToNewTrade && (
                    <button
                        type="button"
                        onClick={onBackToNewTrade}
                        className="mb-1 inline-flex min-h-6 items-center gap-1.5 self-start py-0.5 text-xs font-medium text-zinc-600 transition-colors hover:text-zinc-900"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        {backLabel}
                    </button>
                )}
                <div className="flex items-center justify-between gap-2 pr-8">
                    <DialogTitle className="text-xl font-bold text-zinc-900">
                        {mode === "add" ? "Add to Position" : mode === "reduce" ? "Reduce Position" : "Close Position"}
                    </DialogTitle>
                    <div className="flex items-center gap-1.5 shrink-0">
                        <span className={`text-xs font-mono font-semibold px-2 py-0.5 rounded ${
                            isBuy ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-rose-50 text-rose-700 border border-rose-200"
                        }`}>
                            {isBuy ? "Long" : "Short"}
                        </span>
                        <span className="font-mono font-bold text-xs text-zinc-800 bg-zinc-100 px-2 py-0.5 rounded border border-zinc-200">
                            {existingTrade.symbolName}
                        </span>
                    </div>
                </div>
                <DialogDescription className="text-xs text-zinc-500 text-left">
                    Current holding: <strong className="text-zinc-800 font-mono">{formatQty(originalQty)} units</strong> @ <strong className="text-zinc-800 font-mono">${formatPrice(currentPrice)}</strong>
                </DialogDescription>
            </DialogHeader>

            <div role="group" aria-label="Adjustment mode" className="grid grid-cols-3 gap-1.5 p-1 bg-zinc-100/90 rounded-lg shrink-0 mb-3 border border-zinc-200/60">
                <button
                    type="button"
                    aria-pressed={mode === "add"}
                    onClick={() => handleModeChange("add")}
                    className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-colors duration-150 flex items-center justify-center gap-1.5 ${
                        mode === "add"
                            ? "bg-white text-emerald-700 shadow-xs border border-zinc-200/80 font-bold"
                            : "text-zinc-600 hover:text-zinc-800"
                    }`}
                >
                    <PlusCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    Add
                </button>
                <button
                    type="button"
                    aria-pressed={mode === "reduce"}
                    onClick={() => handleModeChange("reduce")}
                    className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-colors duration-150 flex items-center justify-center gap-1.5 ${
                        mode === "reduce"
                            ? "bg-white text-amber-700 shadow-xs border border-zinc-200/80 font-bold"
                            : "text-zinc-600 hover:text-zinc-800"
                    }`}
                >
                    <MinusCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    Reduce
                </button>
                <button
                    type="button"
                    aria-pressed={mode === "close"}
                    onClick={() => handleModeChange("close")}
                    className={`py-1.5 px-2 text-xs font-semibold rounded-md transition-colors duration-150 flex items-center justify-center gap-1.5 ${
                        mode === "close"
                            ? "bg-white text-rose-700 shadow-xs border border-zinc-200/80 font-bold"
                            : "text-zinc-600 hover:text-zinc-800"
                    }`}
                >
                    <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                    Close
                </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-3.5 pr-1">
                <div className={`flex items-start gap-2 p-2.5 rounded-lg text-xs border ${
                    mode === "add" 
                        ? "bg-emerald-50/70 border-emerald-200 text-emerald-900"
                        : mode === "reduce"
                        ? "bg-amber-50/70 border-amber-200 text-amber-900"
                        : "bg-rose-50/70 border-rose-200 text-rose-900"
                }`}>
                    <Info className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
                    <div>
                        {mode === "add" && (
                            <p>
                                {isBuy
                                    ? "Buy more to expand your long position. Live VWAP entry price will be recalculated dynamically."
                                    : "Sell more to expand your short position. Live VWAP entry price will be recalculated dynamically."}
                            </p>
                        )}
                        {mode === "reduce" && (
                            <p>
                                {isBuy
                                    ? "Sell part of your holding. Realized P&L is locked and recorded without altering original entry baseline."
                                    : "Buy back part of your short position. Realized P&L is locked and recorded without altering original entry baseline."}
                            </p>
                        )}
                        {mode === "close" && (
                            <p>
                                {isBuy
                                    ? `Sell the remaining ${formatQty(originalQty)} units. This will finalize the trade and mark it closed.`
                                    : `Buy to cover the remaining ${formatQty(originalQty)} units. This will finalize the trade and mark it closed.`}
                            </p>
                        )}
                    </div>
                </div>

                <div className="border border-zinc-200/80 rounded-lg p-3 bg-zinc-50/50">
                    <h3 className="text-xs font-semibold text-zinc-600 mb-2">Event Timestamp</h3>
                    <div className="flex gap-3">
                        <div className="flex flex-col flex-1 gap-1">
                            <Label htmlFor="adjust-date" className="text-xs text-zinc-600">Date</Label>
                            <Controller
                                name="adjustDate"
                                control={control}
                                render={({ field }) => (
                                    <Popover modal={true} open={datePopoverOpen} onOpenChange={setDatePopoverOpen}>
                                        <PopoverTrigger asChild>
                                            <Button
                                                id="adjust-date"
                                                type="button"
                                                variant="outline"
                                                className="justify-start text-left font-normal text-xs bg-white border-zinc-200 h-9"
                                            >
                                                <CalendarIcon className="h-3.5 w-3.5 mr-2 text-zinc-500" aria-hidden="true" />
                                                {adjustDateVal ? (
                                                    format(adjustDateVal, "dd MMM yyyy")
                                                ) : (
                                                    <span className="text-zinc-500">Pick date</span>
                                                )}
                                            </Button>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-auto p-0" align="start">
                                            <Calendar
                                                mode="single"
                                                selected={adjustDateVal}
                                                disabled={
                                                    existingTrade.openDate
                                                        ? (date) => dayjs(date).startOf("day").isBefore(dayjs(existingTrade.openDate).startOf("day"))
                                                        : undefined
                                                }
                                                onSelect={(date) => {
                                                    if (date) {
                                                        setAdjustDateVal(date);
                                                        field.onChange(dayjs(date).format("YYYY-MM-DD"));
                                                        setDatePopoverOpen(false);
                                                    }
                                                }}
                                            />
                                        </PopoverContent>
                                    </Popover>
                                )}
                            />
                            {errors.adjustDate && (
                                <span className="text-xs text-rose-700">{errors.adjustDate.message}</span>
                            )}
                        </div>

                        <div className="flex flex-col flex-1 gap-1">
                            <Label htmlFor="adjust-time" className="text-xs text-zinc-600">Time</Label>
                            <Input
                                id="adjust-time"
                                type="time"
                                className="w-full text-xs bg-white border-zinc-200 h-9"
                                {...register("adjustTime")}
                            />
                            {errors.adjustTime && (
                                <span className="text-xs text-rose-700">{errors.adjustTime.message}</span>
                            )}
                        </div>
                    </div>
                </div>

                <div className="border border-zinc-200/80 rounded-lg p-3 bg-zinc-50/50">
                    <div className="flex items-center justify-between mb-2">
                        <h3 className="text-xs font-semibold text-zinc-600">
                            {mode === "add" ? "Scale-in Details" : mode === "reduce" ? "Scale-out Details" : "Exit Details"}
                        </h3>
                        {mode === "reduce" && (
                            <div className="flex items-center gap-1">
                                {[25, 50, 75, 100].map((pct) => (
                                    <button
                                        key={pct}
                                        type="button"
                                        onClick={() => handleQuickPercent(pct)}
                                        className="text-xs font-mono font-semibold px-2 py-0.5 rounded bg-zinc-200 hover:bg-zinc-300 text-zinc-700 transition-colors"
                                    >
                                        {pct === 100 ? "100%" : `${pct}%`}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                    <div className="flex gap-3">
                        <div className="flex flex-col flex-1 gap-1">
                            <Label htmlFor="adjustQty" className="text-xs text-zinc-600 font-medium">
                                {mode === "add" ? "Quantity to Add" : mode === "reduce" ? "Quantity to Reduce" : "Total Closing Quantity"}
                            </Label>
                            <Input
                                type="number"
                                id="adjustQty"
                                min="0"
                                step="any"
                                disabled={mode === "close"}
                                placeholder={mode === "close" ? String(originalQty) : "e.g. 500"}
                                className={`w-full text-sm font-mono tabular-nums bg-white border-zinc-200 ${mode === "close" ? "font-bold text-zinc-600 bg-zinc-100" : ""}`}
                                {...register("adjustQty")}
                            />
                            {errors.adjustQty ? (
                                <span className="text-xs text-rose-700">{errors.adjustQty.message}</span>
                            ) : exceedsHolding ? (
                                <span className="text-xs text-rose-700">
                                    Exceeds current holding ({formatQty(originalQty)} units).
                                </span>
                            ) : null}
                        </div>

                        <div className="flex flex-col flex-1 gap-1">
                            <Label htmlFor="adjustPrice" className="text-xs text-zinc-600 font-medium">
                                {mode === "add"
                                    ? (isBuy ? "Buy Price" : "Short Sell Price")
                                    : (isBuy ? "Sell Price" : "Buy-to-Cover Price")}
                            </Label>
                            <Input
                                type="number"
                                id="adjustPrice"
                                min="0"
                                step="any"
                                placeholder="0.00"
                                className="w-full text-sm font-mono tabular-nums bg-white border-zinc-200"
                                {...register("adjustPrice")}
                            />
                            {errors.adjustPrice && (
                                <span className="text-xs text-rose-700">{errors.adjustPrice.message}</span>
                            )}
                        </div>
                    </div>
                </div>

                <div className="border border-dashed border-zinc-300 rounded-lg p-3 bg-zinc-50/40">
                    <h3 className="text-xs font-semibold text-zinc-600 mb-2">Live Preview</h3>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="flex flex-col">
                            <span className="text-zinc-500">Current Holding</span>
                            <span className="font-mono font-semibold text-zinc-700 tabular-nums">{formatQty(originalQty)} units</span>
                        </div>
                        <div className="flex flex-col">
                            <span className="text-zinc-500">
                                {mode === "add" ? "Estimated New Total" : "Remaining After Action"}
                            </span>
                            <span className="font-mono font-bold text-zinc-800 tabular-nums">
                                {exceedsHolding ? (
                                    <span className="text-rose-700">Invalid quantity</span>
                                ) : mode === "close" || previewQty <= 0 ? (
                                    <span className="text-rose-700">0 (Position Closed)</span>
                                ) : (
                                    `${formatQty(previewQty)} units`
                                )}
                            </span>
                        </div>
                        <div className="flex flex-col col-span-2 border-t border-zinc-200/60 pt-2 mt-1">
                            {exceedsHolding ? (
                                <span className="text-xs text-rose-700">
                                    Reduce quantity cannot exceed {formatQty(originalQty)} units.
                                </span>
                            ) : adjQty > 0 && adjPrice > 0 ? (
                                <>
                                    {mode === "add" ? (
                                        <div className="flex items-center justify-between">
                                            <span className="text-zinc-600">Recalculated Average Entry (VWAP):</span>
                                            <span className="font-mono font-bold text-emerald-700 text-sm tabular-nums">
                                                ${formatPrice(previewPrice)}
                                            </span>
                                        </div>
                                    ) : (
                                        <div className="flex items-center justify-between">
                                            <span className="text-zinc-600">
                                                {mode === "close" || isFullCloseFromReduce ? "Final Realized P&L:" : "Realized P&L on this Reduction:"}
                                            </span>
                                            <div className="flex items-center gap-1.5">
                                                <span className={`font-mono font-bold text-sm tabular-nums ${
                                                    previewPL !== null && previewPL > 0
                                                        ? "text-emerald-700"
                                                        : previewPL !== null && previewPL < 0
                                                        ? "text-rose-700"
                                                        : "text-zinc-700"
                                                }`}>
                                                    {previewPL !== null ? `${previewPL > 0 ? "+" : previewPL < 0 ? "-" : ""}$${Math.abs(previewPL).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "—"}
                                                </span>
                                                {previewPLPercent !== null && (
                                                    <span className={`text-xs font-mono font-bold px-1.5 py-0.5 rounded tabular-nums ${
                                                        previewPLPercent > 0
                                                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                                            : previewPLPercent < 0
                                                            ? "bg-rose-50 text-rose-700 border border-rose-200"
                                                            : "bg-zinc-100 text-zinc-700 border border-zinc-200"
                                                    }`}>
                                                        {previewPLPercent > 0 ? "+" : ""}{previewPLPercent.toFixed(2)}%
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </>
                            ) : (
                                <span className="text-zinc-500 text-xs">
                                    Enter price &amp; quantity above to see real-time calculation preview
                                </span>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            <div className="shrink-0 pt-3 mt-auto border-t border-zinc-200 bg-white">
                <div className="flex gap-3 justify-end">
                    {onRequestClose ? (
                        <CustomButton isBlack={false} type="button" onClick={onRequestClose} disabled={submitting}>
                            Cancel
                        </CustomButton>
                    ) : (
                        <DialogClose asChild>
                            <CustomButton isBlack={false} type="button" disabled={submitting}>
                                Cancel
                            </CustomButton>
                        </DialogClose>
                    )}
                    <CustomButton
                        isBlack
                        type="submit"
                        disabled={submitting || exceedsHolding}
                    >
                        {submitting
                            ? "Saving…"
                            : mode === "add" 
                            ? "Confirm Add to Position" 
                            : mode === "reduce" && !isFullCloseFromReduce
                            ? "Confirm Reduction" 
                            : "Confirm Full Close"}
                    </CustomButton>
                </div>
            </div>
        </form>
    );
};
