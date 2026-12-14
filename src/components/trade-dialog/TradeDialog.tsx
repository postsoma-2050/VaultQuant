"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import dayjs from "dayjs";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";

import { Trades } from "@/types";
import { DialogClose, DialogTitle, DialogHeader, DialogDescription } from "../ui/dialog";
import { CustomButton } from "../CustomButton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import DeleteTradeDialog from "../history/DeleteTradeDialog";
import { useDeleteTrade } from "@/hooks/useDeleteTrade";
import { useDeleteOpenTrade } from "@/hooks/useDeleteOpenTrade";
import { setIsDialogOpen } from "@/redux/slices/calendarSlice";
import { useAppDispatch, useAppSelector } from "@/redux/store";

import { useTradeForm } from "./hooks/useTradeForm";
import { OpenDetailsTab } from "./OpenDetailsTab";
import { CloseDetailsTab } from "./CloseDetailsTab";
import { StrategyTab } from "./StrategyTab";
import { TradeNotesTab } from "./TradeNotesTab";
import { AdjustPositionTab } from "./AdjustPositionTab";
import { getCustomFieldNames } from "@/server/actions/user";

interface TradeDialogProps {
    editMode?: boolean;
    existingTrade?: Trades;
    day?: dayjs.Dayjs | undefined;
    onRequestClose?: () => void;
    onAttemptClose?: () => void;
    initialTab?: "open-details" | "close-details" | "strategy" | "notes" | "adjust-position";
    prefilledQtyChange?: number;
    initialAdjustMode?: "add" | "reduce" | "close";
    headerAction?: React.ReactNode;
    onDirtyChange?: (dirty: boolean) => void;
    discardPromptOpen?: boolean;
    onCancelDiscard?: () => void;
    onConfirmDiscard?: () => void;
}

export const TradeDialog = ({
    editMode = false,
    existingTrade,
    day,
    onRequestClose,
    onAttemptClose,
    initialTab = "open-details",
    prefilledQtyChange,
    initialAdjustMode,
    headerAction,
    onDirtyChange,
    discardPromptOpen = false,
    onCancelDiscard,
    onConfirmDiscard,
}: TradeDialogProps) => {
    const router = useRouter();
    const dispatch = useAppDispatch();
    const { handleDeleteTradeRecord } = useDeleteTrade();
    const { handleDeleteOpenTrade } = useDeleteOpenTrade();

    const [activeTab, setActiveTab] = useState(initialTab);
    const [adjustTargetTrade, setAdjustTargetTrade] = useState<Trades | null>(existingTrade || null);
    const [adjustMode, setAdjustMode] = useState<"add" | "reduce" | "close">(initialAdjustMode || (prefilledQtyChange && prefilledQtyChange < 0 ? "reduce" : "add"));
    const [isFromNewTradeFlow, setIsFromNewTradeFlow] = useState(false);
    const [isDeleteOpen, setIsDeleteOpen] = useState(false);
    const [notesValue, setNotesValue] = useState<string | undefined>(existingTrade?.notes);

    useEffect(() => {
        if (initialTab) {
            setActiveTab(initialTab);
        }
    }, [initialTab]);

    useEffect(() => {
        if (initialAdjustMode) {
            setAdjustMode(initialAdjustMode);
        }
    }, [initialAdjustMode]);

    useEffect(() => {
        if (existingTrade) {
            setAdjustTargetTrade(existingTrade);
            setNotesValue(existingTrade.notes);
        }
    }, [existingTrade]);

    const tradeForm = useTradeForm({
        editMode,
        existingTrade,
        day,
        onRequestClose,
    });

    // State for custom field names
    const [openFieldNames, setOpenFieldNames] = useState<string[]>([]);
    const [closeFieldNames, setCloseFieldNames] = useState<string[]>([]);

    // Fetch custom field names on mount
    const fetchFieldNames = useCallback(async () => {
        const result = await getCustomFieldNames();
        if (!("error" in result)) {
            setOpenFieldNames(result.openFields);
            setCloseFieldNames(result.closeFields);
        }
    }, []);

    useEffect(() => {
        fetchFieldNames();
    }, [fetchFieldNames]);

    const handleSelectExistingPosition = (targetTrade: Trades, selectedMode: "add" | "reduce" | "close") => {
        setAdjustTargetTrade(targetTrade);
        setAdjustMode(selectedMode);
        setIsFromNewTradeFlow(true);
        setActiveTab("adjust-position");
    };

    const tradesInStore = useAppSelector((state) => state.tradeRecords.listOfTrades);
    const formSymbol = (tradeForm.form.watch("symbolName") || "").trim().toUpperCase();
    const formPositionType = (tradeForm.form.watch("positionType") || "").toLowerCase();
    const formCloseDate = tradeForm.form.watch("closeDate");
    const formSellPrice = tradeForm.form.watch("sellPrice");
    const formResult = tradeForm.form.watch("result");

    const { errors, isDirty } = tradeForm.form.formState;

    useEffect(() => {
        onDirtyChange?.(isDirty);
    }, [isDirty, onDirtyChange]);

    const headerSubtitle = useMemo(() => {
        if (editMode && existingTrade) {
            return [
                existingTrade.symbolName,
                existingTrade.positionType === "buy" ? "Long" : "Short",
            ]
                .filter(Boolean)
                .join(" · ");
        }
        const dateLabel = tradeForm.openDate
            ? dayjs(tradeForm.openDate).format("ddd, D MMM YYYY")
            : day
            ? day.format("ddd, D MMM YYYY")
            : "Pick an open date";
        return formSymbol ? `${formSymbol} · ${dateLabel}` : dateLabel;
    }, [editMode, existingTrade, tradeForm.openDate, day, formSymbol]);

    const hasOpenErrors = Boolean(
        errors.openDate || errors.openTime || errors.symbolName || errors.positionType || errors.entryPrice || errors.quantity
    );
    const hasCloseErrors = Boolean(
        errors.closeDate || errors.closeTime || errors.sellPrice || errors.quantitySold || errors.result || errors.rating || errors.closeOtherDetails
    );
    const hasCloseData = Boolean(
        (formCloseDate && formCloseDate.trim() !== "") ||
        (formSellPrice || "").trim() !== "" ||
        (formResult || "").trim() !== ""
    );
    const hasStrategyErrors = Boolean(
        errors.strategyId || errors.strategyName || errors.appliedOpenRules || errors.appliedCloseRules
    );
    const hasStrategySelected = Boolean(tradeForm.selectedStrategyId);

    const hasMatchingActiveTrade = useMemo(() => {
        if (editMode || (formCloseDate && formCloseDate.trim() !== "") || !formSymbol || !formPositionType || !tradesInStore) return false;
        return tradesInStore.some((t) => {
            const isActive = t.isActiveTrade !== false && (!t.closeDate || t.closeDate === "");
            return isActive &&
                   (t.symbolName || "").trim().toUpperCase() === formSymbol &&
                   (t.positionType || "").toLowerCase() === formPositionType;
        });
    }, [editMode, formCloseDate, formSymbol, formPositionType, tradesInStore]);

    const disabledReason = useMemo(() => {
        if (editMode) return null;
        if (hasMatchingActiveTrade) {
            return "An open position for this symbol already exists — choose Add, Reduce, or Close above.";
        }
        if (tradeForm.validationState === "validating") {
            return "Checking symbol market data…";
        }
        if (tradeForm.validationState === "invalid" && !tradeForm.bypassValidation) {
            return "Symbol wasn’t found on Yahoo Finance — click “Add anyway” to submit.";
        }
        return null;
    }, [editMode, hasMatchingActiveTrade, tradeForm.validationState, tradeForm.bypassValidation]);

    const handleFormInvalid = (errors: Record<string, unknown>) => {
        const keys = Object.keys(errors);
        let targetTab: "open-details" | "close-details" | "strategy" = "open-details";
        if (keys.some((k) => ["closeDate", "closeTime", "sellPrice", "quantitySold", "result", "rating", "closeOtherDetails"].includes(k))) {
            targetTab = "close-details";
        } else if (keys.some((k) => ["strategyId", "strategyName", "appliedOpenRules", "appliedCloseRules"].includes(k))) {
            targetTab = "strategy";
        }
        setActiveTab(targetTab);

        const findMessage = (obj: unknown): string | undefined => {
            if (!obj || typeof obj !== "object") return undefined;
            if ("message" in obj && typeof (obj as { message?: unknown }).message === "string") {
                return (obj as { message: string }).message;
            }
            for (const val of Object.values(obj as Record<string, unknown>)) {
                const nested = findMessage(val);
                if (nested) return nested;
            }
            return undefined;
        };
        toast.error(findMessage(errors) || "Please fix the highlighted fields before submitting.");
    };

    const handleConfirmDelete = async (): Promise<boolean> => {
        if (!existingTrade) return false;
        const isOpen = existingTrade.isActiveTrade !== false && (!existingTrade.closeDate || existingTrade.closeDate === "");
        const deleted = isOpen
            ? await handleDeleteOpenTrade(existingTrade.id)
            : await handleDeleteTradeRecord(existingTrade.id, existingTrade.result, existingTrade.closeDate);
        if (deleted) {
            const dayKey = day !== undefined ? day.format("DD-MM-YYYY") : "any";
            dispatch(setIsDialogOpen({ key: dayKey, value: false }));
            onRequestClose?.();
            router.refresh();
        }
        return deleted;
    };

    if (activeTab === "adjust-position" && (adjustTargetTrade || existingTrade)) {
        const tradeToAdjust = adjustTargetTrade || existingTrade!;
        return (
            <div className="w-full flex flex-col flex-1 h-full overflow-hidden">
                <AdjustPositionTab
                    existingTrade={tradeToAdjust}
                    onRequestClose={onRequestClose}
                    prefilledQtyChange={prefilledQtyChange}
                    initialAdjustMode={adjustMode}
                    backLabel={editMode ? "Back to Edit Trade" : "Back to New Trade"}
                    onBackToNewTrade={isFromNewTradeFlow ? () => {
                        setActiveTab("open-details");
                        setIsFromNewTradeFlow(false);
                    } : undefined}
                />
            </div>
        );
    }

    return (
        <>
        <form
            onSubmit={(e) => e.preventDefault()}
            className="w-full flex flex-col flex-1 h-full overflow-hidden">

            <DialogHeader className="mb-4 shrink-0 text-left space-y-1">
                <DialogTitle className="pr-9 text-left text-lg font-semibold leading-7 tracking-tight text-zinc-900">
                    {editMode ? "Edit trade" : "New trade"}
                </DialogTitle>
                <div className="flex items-center justify-between gap-3">
                    <DialogDescription className="text-left text-xs text-zinc-500 tabular-nums">
                        {headerSubtitle}
                    </DialogDescription>
                    {headerAction && <div className="shrink-0">{headerAction}</div>}
                </div>
            </DialogHeader>

            <Tabs value={activeTab} onValueChange={(val) => setActiveTab(val as "open-details" | "close-details" | "strategy" | "notes" | "adjust-position")} className="flex flex-col flex-1 min-h-0 overflow-hidden">
                <TabsList className={`grid w-full mb-4 shrink-0 ${editMode ? "grid-cols-4" : "grid-cols-3"}`}>
                    <TabsTrigger value="open-details" className="gap-1.5">
                        <span>Open</span>
                        {hasOpenErrors && <span className="h-1.5 w-1.5 rounded-full bg-rose-600" aria-label="Has errors" />}
                    </TabsTrigger>
                    <TabsTrigger value="close-details" className="gap-1.5">
                        <span>Close</span>
                        {hasCloseErrors ? (
                            <span className="h-1.5 w-1.5 rounded-full bg-rose-600" aria-label="Has errors" />
                        ) : hasCloseData ? (
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" aria-label="Has close details" />
                        ) : null}
                    </TabsTrigger>
                    <TabsTrigger value="strategy" className="gap-1.5">
                        <span>Strategy</span>
                        {hasStrategyErrors ? (
                            <span className="h-1.5 w-1.5 rounded-full bg-rose-600" aria-label="Has errors" />
                        ) : hasStrategySelected ? (
                            <span className="h-1.5 w-1.5 rounded-full bg-blue-600" aria-label="Strategy selected" />
                        ) : null}
                    </TabsTrigger>
                    {editMode && <TabsTrigger value="notes">Notes</TabsTrigger>}
                </TabsList>

                {/* Scrollable content area */}
                <div className="flex-1 overflow-y-auto min-h-0 -mr-1 pr-1">
                    <TabsContent value="open-details" className="mt-0 data-[state=inactive]:hidden">
                        <OpenDetailsTab
                            form={tradeForm.form}
                            openDate={tradeForm.openDate}
                            setOpenDate={tradeForm.setOpenDate}
                            symbolLabels={tradeForm.symbolLabels}
                            day={day}
                            userFieldNames={openFieldNames}
                            onFieldNamesChange={fetchFieldNames}
                            editMode={editMode}
                            existingTrade={existingTrade}
                            validationState={tradeForm.validationState}
                            validationPrice={tradeForm.validationPrice}
                            setValidationState={tradeForm.setValidationState}
                            setValidationPrice={tradeForm.setValidationPrice}
                            bypassValidation={tradeForm.bypassValidation}
                            setBypassValidation={tradeForm.setBypassValidation}
                            onAcceptVerifiedSymbol={tradeForm.acceptVerifiedSymbol}
                            onSelectExistingPosition={handleSelectExistingPosition}
                        />
                    </TabsContent>

                    <TabsContent value="close-details" className="mt-0 data-[state=inactive]:hidden">
                        <CloseDetailsTab
                            isLedgerEdit={Boolean(editMode && existingTrade?.closeDate && existingTrade.closeEvents?.length)}
                            isClosingOpenTrade={Boolean(editMode && existingTrade && !existingTrade.closeDate)}
                            remainingQuantity={tradeForm.remainingQuantity}
                            avgEntryPrice={tradeForm.currentAvgEntryPrice}
                            form={tradeForm.form}
                            openDate={tradeForm.openDate}
                            closeDate={tradeForm.closeDate}
                            setCloseDate={tradeForm.setCloseDate}
                            userFieldNames={closeFieldNames}
                            onFieldNamesChange={fetchFieldNames}
                            closeEvents={existingTrade?.closeEvents || []}
                        />
                    </TabsContent>

                    <TabsContent value="strategy" className="mt-0 data-[state=inactive]:hidden">
                        <StrategyTab
                            form={tradeForm.form}
                            strategies={tradeForm.localStrategies}
                            selectedStrategyId={tradeForm.selectedStrategyId}
                            checkedOpenRules={tradeForm.checkedOpenRules}
                            checkedCloseRules={tradeForm.checkedCloseRules}
                            onStrategyChange={tradeForm.handleStrategyChange}
                            onOpenRuleToggle={tradeForm.handleOpenRuleToggle}
                            onCloseRuleToggle={tradeForm.handleCloseRuleToggle}
                        />
                    </TabsContent>

                    {editMode && existingTrade && (
                        <TabsContent value="notes" className="mt-0 data-[state=inactive]:hidden">
                            <TradeNotesTab 
                                existingTrade={existingTrade}
                                currentNotes={notesValue}
                                onNotesChange={(newNotesJson) => {
                                    setNotesValue(newNotesJson);
                                    tradeForm.form.setValue("notes", newNotesJson);
                                }}
                            />
                        </TabsContent>
                    )}
                </div>
            </Tabs>

            {/* Fixed footer with buttons - outside Tabs to stick to bottom */}
            <div className="shrink-0 pt-3 mt-auto border-t border-zinc-200 bg-white">
                {discardPromptOpen && (
                    <div className="mb-3 flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/90 px-3 py-2">
                        <span className="text-xs font-medium text-amber-950">Discard unsaved changes?</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                            <button
                                type="button"
                                onClick={onCancelDiscard}
                                className="rounded-md px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-white/80 transition-colors"
                            >
                                Keep editing
                            </button>
                            <button
                                type="button"
                                onClick={onConfirmDiscard}
                                className="rounded-md bg-rose-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-rose-700 transition-colors"
                            >
                                Discard
                            </button>
                        </div>
                    </div>
                )}
                {disabledReason && !discardPromptOpen && (
                    <p className="mb-2.5 text-xs text-amber-800 bg-amber-50/80 border border-amber-200/80 rounded-md px-2.5 py-1.5">
                        {disabledReason}
                    </p>
                )}
                <div className="flex items-center justify-between gap-3">
                    {editMode && existingTrade ? (
                        <button
                            type="button"
                            onClick={() => setIsDeleteOpen(true)}
                            disabled={tradeForm.submittingTrade}
                            className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition-colors disabled:opacity-50"
                        >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Delete
                        </button>
                    ) : <span />}

                    <div className="flex gap-3 justify-end">
                        {onRequestClose ? (
                            <CustomButton
                                isBlack={false}
                                type="button"
                                onClick={onAttemptClose ?? onRequestClose}
                                disabled={tradeForm.submittingTrade}
                            >
                                Cancel
                            </CustomButton>
                        ) : (
                            <DialogClose asChild>
                                <CustomButton isBlack={false} type="button" disabled={tradeForm.submittingTrade}>
                                    Cancel
                                </CustomButton>
                            </DialogClose>
                        )}
                        <CustomButton
                            isBlack
                            type="button"
                            onClick={() => void tradeForm.form.handleSubmit(tradeForm.onSubmit, handleFormInvalid)()}
                            disabled={
                                tradeForm.submittingTrade ||
                                (!editMode && tradeForm.validationState === "validating") ||
                                (!editMode && tradeForm.validationState === "invalid" && !tradeForm.bypassValidation) ||
                                (!editMode && hasMatchingActiveTrade)
                            }
                        >
                            {tradeForm.submittingTrade
                                ? "Saving…"
                                : editMode
                                ? "Update trade"
                                : "Add trade"}
                        </CustomButton>
                    </div>
                </div>
            </div>
        </form>
        {editMode && existingTrade && (
            <DeleteTradeDialog
                isOpen={isDeleteOpen}
                onOpenChange={setIsDeleteOpen}
                symbolName={existingTrade.symbolName}
                message={`Are you sure you want to delete "${existingTrade.symbolName}" (${
                    existingTrade.quantitySold && Number(existingTrade.quantitySold) > 0 && (!existingTrade.quantity || Number(existingTrade.quantity) === 0)
                        ? existingTrade.quantitySold
                        : (existingTrade.quantity || 0)
                } shares)?`}
                onConfirm={handleConfirmDelete}
            />
        )}
        </>
    );
};
