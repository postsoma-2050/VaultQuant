"use client";

import { useEffect, useState } from "react";
import { format } from "date-fns";
import dayjs from "dayjs";
import { CalendarIcon, AlertCircle } from "lucide-react";
import { Controller, UseFormReturn } from "react-hook-form";
import { z } from "zod";

import { newTradeFormSchema } from "@/zodSchema/schema";
import { CloseEvent } from "@/types/dbSchema.types";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { Calendar } from "../ui/calendar";
import { Button } from "../ui/button";
import { Label } from "../ui/label";
import { Input } from "../ui/input";
import { StarRating } from "../calendar/StarRating";
import { useAutoCalcResult } from "./hooks/useAutoCalcResult";
import { CustomFieldsSection } from "./CustomFieldsSection";

interface CloseDetailsTabProps {
    form: UseFormReturn<z.infer<typeof newTradeFormSchema>>;
    openDate: Date | undefined;
    closeDate: Date | undefined;
    setCloseDate: (date: Date | undefined) => void;
    userFieldNames: string[];
    onFieldNamesChange?: () => void;
    closeEvents?: CloseEvent[];
    isLedgerEdit?: boolean;
    isClosingOpenTrade?: boolean;
    remainingQuantity?: number;
    avgEntryPrice?: number;
}

export const CloseDetailsTab = ({
    form,
    openDate,
    closeDate,
    setCloseDate,
    userFieldNames,
    onFieldNamesChange,
    closeEvents = [],
    isLedgerEdit = false,
    isClosingOpenTrade = false,
    remainingQuantity,
    avgEntryPrice,
}: CloseDetailsTabProps) => {
    const { register, control, formState: { errors }, setValue, watch } = form;
    const [closeDatePopoverOpen, setCloseDatePopoverOpen] = useState(false);
    const [manualResultActive, setManualResultActive] = useState(
        Boolean(isLedgerEdit || (closeDate && watch("result")))
    );

    // Auto-calculate result from entry/exit prices (disabled for ledger edits)
    const { setUserModifiedResult, resetUserModified } = useAutoCalcResult(
        form,
        !isLedgerEdit,
        Boolean(isLedgerEdit || (closeDate && watch("result")))
    );

    // Watch values for UI display and validation
    const quantityValue = watch("quantity");
    const quantitySoldValue = watch("quantitySold");
    const closeDateValue = watch("closeDate");
    const sellPriceValue = watch("sellPrice");
    const positionTypeValue = watch("positionType");
    const formEntryPriceValue = watch("entryPrice");

    // Calculate remaining quantity (use live remaining quantity when closing an active trade)
    const remainingQty = isClosingOpenTrade && remainingQuantity !== undefined
        ? remainingQuantity
        : (Number(quantityValue) || 0);
    const hasPartialCloses = closeEvents.length > 0;
    const hasCloseDate = Boolean(closeDateValue && closeDateValue.trim() !== "");

    // Only prefill quantitySold once a closeDate is selected
    useEffect(() => {
        if (!hasCloseDate || isLedgerEdit) return;
        const currentQuantitySold = watch("quantitySold");
        if ((!currentQuantitySold || currentQuantitySold.trim() === "") && remainingQty > 0) {
            setValue("quantitySold", String(remainingQty), { shouldDirty: false, shouldValidate: true });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hasCloseDate, remainingQty, isLedgerEdit]);

    // When closing an adjusted open trade with VWAP different from initialEntryPrice, compute accurate preview P&L
    useEffect(() => {
        if (!isClosingOpenTrade || isLedgerEdit || manualResultActive) return;
        const effectiveEntry = avgEntryPrice && avgEntryPrice > 0 ? avgEntryPrice : Number(formEntryPriceValue);
        const exitNum = Number(sellPriceValue);
        const soldNum = Number(quantitySoldValue) || remainingQty;
        if (Number.isFinite(effectiveEntry) && effectiveEntry > 0 && Number.isFinite(exitNum) && exitNum > 0 && soldNum > 0) {
            const mult = positionTypeValue === "sell" ? -1 : 1;
            const calc = ((exitNum - effectiveEntry) * soldNum * mult).toFixed(2);
            setValue("result", calc, { shouldDirty: true, shouldValidate: true });
        }
    }, [isClosingOpenTrade, isLedgerEdit, manualResultActive, avgEntryPrice, formEntryPriceValue, sellPriceValue, quantitySoldValue, remainingQty, positionTypeValue, setValue]);

    // Validate quantitySold doesn't exceed remaining quantity
    const quantitySoldNum = Number(quantitySoldValue) || 0;
    const isPartialClose = !isLedgerEdit && quantitySoldNum > 0 && quantitySoldNum < remainingQty;
    const exceedsQuantity = !isLedgerEdit && quantitySoldNum > remainingQty && remainingQty > 0;

    return (
        <div className="flex flex-col divide-y divide-zinc-200/80">
            {/* Warning message about required fields */}
            <div className="pb-4">
                <div className="flex items-start gap-2 p-3 bg-amber-50/80 border border-amber-200/80 rounded-lg text-amber-900">
                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-amber-700" aria-hidden="true" />
                    <div className="text-xs">
                        <p className="font-medium">
                            {isClosingOpenTrade
                                ? "To close this active position, provide:"
                                : "To record a closed trade, provide:"}
                        </p>
                        <ul className="mt-1 space-y-0.5 list-disc list-inside text-amber-800">
                            <li>Close date</li>
                            {isClosingOpenTrade && <li>Exit price (used to compute realized P&amp;L)</li>}
                            {!isClosingOpenTrade && <li>Result (Profit / Loss)</li>}
                        </ul>
                        {hasPartialCloses && !isLedgerEdit && (
                            <p className="mt-2 text-amber-800">
                                Remaining position size: <span className="font-mono font-semibold tabular-nums">{remainingQty}</span> units
                                {avgEntryPrice && avgEntryPrice > 0 ? ` @ $${avgEntryPrice.toLocaleString("en-US", { maximumFractionDigits: 4 })} VWAP` : ""}
                            </p>
                        )}
                    </div>
                </div>
            </div>

            {/* Date and Time Section */}
            <div className="py-5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-3">When did you close</h3>
                <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between">
                            <Label htmlFor="close-date" className="text-xs font-medium text-zinc-700">
                                Date
                            </Label>
                            {errors.closeDate && (
                                <span className="text-xs text-rose-700">
                                    {errors.closeDate.message}
                                </span>
                            )}
                        </div>
                        <Controller
                            name="closeDate"
                            control={control}
                            render={({ field }) => (
                                <Popover modal={true} open={closeDatePopoverOpen} onOpenChange={setCloseDatePopoverOpen}>
                                    <PopoverTrigger asChild>
                                        <Button
                                            id="close-date"
                                            type="button"
                                            variant="outline"
                                            className="h-9 w-full justify-start text-left font-normal text-sm border-zinc-200 hover:bg-zinc-50"
                                        >
                                            <CalendarIcon className="h-4 w-4 text-zinc-500 shrink-0" aria-hidden="true" />
                                            {closeDate ? (
                                                <span className="tabular-nums text-zinc-900">{format(closeDate, "dd MMM yyyy")}</span>
                                            ) : (
                                                <span className="text-zinc-500">Pick a date</span>
                                            )}
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent align="start">
                                        <Calendar
                                            mode="single"
                                            selected={closeDate}
                                            onSelect={(date) => {
                                                setCloseDate(date);
                                                field.onChange(date ? dayjs(date).format("YYYY-MM-DD") : "");
                                                if (date) {
                                                    const currentCloseTime = form.getValues("closeTime");
                                                    if (!currentCloseTime || currentCloseTime.trim() === "") {
                                                        form.setValue("closeTime", dayjs().format("HH:mm"));
                                                    }
                                                    setCloseDatePopoverOpen(false);
                                                }
                                            }}
                                            disabled={
                                                openDate
                                                    ? (date) => dayjs(date).startOf("day").isBefore(dayjs(openDate).startOf("day"))
                                                    : undefined
                                            }
                                        />
                                    </PopoverContent>
                                </Popover>
                            )}
                        />
                        {closeDate && !isLedgerEdit && (
                            <button
                                type="button"
                                onClick={() => {
                                    setCloseDate(undefined);
                                    setValue("closeDate", "", { shouldDirty: true });
                                    setValue("quantitySold", "", { shouldDirty: true });
                                }}
                                className="self-start text-xs text-zinc-500 hover:text-zinc-800 underline mt-0.5"
                            >
                                Clear close date
                            </button>
                        )}
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between">
                            <Label htmlFor="close-time" className="text-xs font-medium text-zinc-700">
                                Time
                            </Label>
                            <span className="text-xs text-zinc-500">
                                Optional
                            </span>
                        </div>
                        <Input
                            type="time"
                            id="close-time"
                            className="h-9 w-full text-sm tabular-nums border-zinc-200"
                            {...register("closeTime")}
                        />
                    </div>
                </div>
            </div>

            {/* Exit Details Section */}
            <div className="py-5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-3">Exit details</h3>
                
                {/* Sell Price and Quantity Sold */}
                <div className="grid grid-cols-2 gap-3 mb-4">
                    <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between">
                            <Label htmlFor="sellPrice" className="text-xs font-medium text-zinc-700">
                                Exit price
                            </Label>
                            {errors.sellPrice && (
                                <span className="text-xs text-rose-700">
                                    {errors.sellPrice.message}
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
                                id="sellPrice"
                                step="any"
                                placeholder="0.00"
                                className="h-9 w-full pl-7 text-sm font-mono tabular-nums border-zinc-200 placeholder:text-zinc-500"
                                {...register("sellPrice")}
                            />
                        </div>
                    </div>
                    <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between">
                            <Label htmlFor="quantitySold" className="text-xs font-medium text-zinc-700">
                                Qty sold
                            </Label>
                            {errors.quantitySold ? (
                                <span className="text-xs text-rose-700">
                                    {errors.quantitySold.message}
                                </span>
                            ) : exceedsQuantity ? (
                                <span className="text-xs text-amber-700">
                                    Exceeds qty
                                </span>
                            ) : isPartialClose ? (
                                <span className="text-xs text-sky-700 font-medium">
                                    Partial close
                                </span>
                            ) : (
                                <span className="text-xs text-zinc-500">
                                    For partial
                                </span>
                            )}
                        </div>
                        <Input
                            type="number"
                            inputMode="decimal"
                            id="quantitySold"
                            readOnly={isLedgerEdit}
                            step="any"
                            placeholder="0"
                            className="h-9 w-full text-sm font-mono tabular-nums border-zinc-200 placeholder:text-zinc-500"
                            {...register("quantitySold")}
                        />
                    </div>
                </div>

                {/* Result - using Controller to properly handle value updates */}
                <div>
                    <div className="flex items-center justify-between mb-1.5">
                        <Label htmlFor="result" className="text-xs font-medium text-zinc-700">
                            Profit / Loss
                        </Label>
                        {errors.result ? (
                            <span className="text-xs text-rose-700">
                                {errors.result.message}
                            </span>
                        ) : isClosingOpenTrade ? (
                            <span className="text-xs text-zinc-500">
                                Computed from exit price vs VWAP
                            </span>
                        ) : manualResultActive && !isLedgerEdit ? (
                            <button
                                type="button"
                                onClick={() => {
                                    setManualResultActive(false);
                                    resetUserModified();
                                }}
                                className="text-xs text-zinc-600 hover:text-zinc-900 underline"
                            >
                                Manual (auto-fill)
                            </button>
                        ) : (
                            <span className="text-xs text-zinc-500">
                                Auto-calculated
                            </span>
                        )}
                    </div>
                    <Controller
                        name="result"
                        control={control}
                        render={({ field }) => (
                            <Input
                                type="number"
                                inputMode="decimal"
                                id="result"
                                readOnly={isLedgerEdit || isClosingOpenTrade}
                                step="any"
                                className={`h-9 w-full text-sm font-mono tabular-nums border-zinc-200 placeholder:text-zinc-500 ${(isLedgerEdit || isClosingOpenTrade) ? "bg-zinc-50 text-zinc-600" : ""}`}
                                value={field.value || ""}
                                onChange={(e) => {
                                    setManualResultActive(true);
                                    setUserModifiedResult();
                                    field.onChange(e);
                                }}
                                onBlur={field.onBlur}
                                placeholder="+100 or -50"
                            />
                        )}
                    />
                    {isLedgerEdit && <p className="mt-2 text-xs leading-5 text-zinc-600">Quantity and P&amp;L come from the execution history. Changes to the final exit or initial entry are recalculated when you save.</p>}
                </div>
            </div>

            {/* Rating Section */}
            <div className="py-5">
                <div className="flex items-center justify-between mb-2">
                    <Label htmlFor="rating" className="text-xs font-medium text-zinc-700">
                        Rate this trade
                    </Label>
                    <span className="text-xs text-zinc-500">
                        Optional
                    </span>
                </div>
                <StarRating setValue={setValue} rating={form.watch("rating")} />
            </div>

            {/* Custom Fields Section */}
            <div className="pt-4 pb-1">
                <CustomFieldsSection
                    form={form}
                    fieldKey="closeOtherDetails"
                    userFieldNames={userFieldNames}
                    onFieldNamesChange={onFieldNamesChange}
                    title="Custom fields"
                />
            </div>
        </div>
    );
};
