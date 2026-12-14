"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
    DialogTitle,
    DialogHeader,
    Dialog,
    DialogContent,
    DialogTrigger,
    DialogDescription,
} from "../ui/dialog";
import { Pencil, Plus } from "lucide-react";
import { Rule } from "@/types/dbSchema.types";
import { v4 as uuidv4 } from "uuid";

import {
    Table,
    TableHeader,
    TableRow,
    TableHead,
    TableBody,
    TableCell,
} from "@/components/ui/table";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import NewRuleForDialog from "./NewRuleForDialog";
import { CustomButton } from "../CustomButton";
import { editStrategy, saveStrategy } from "@/server/actions/strategies";
import { Input } from "../ui/input";
import { toast } from "sonner";
import { useAppDispatch } from "@/redux/store";
import { addStrategyToTheState, editStrategyInTheState } from "@/redux/slices/strategySlice";
import { Label } from "../ui/label";

export const rulesStyle = {
    low: "bg-emerald-100 text-emerald-700 border border-emerald-200",
    medium: "bg-amber-100 text-amber-700 border border-amber-200",
    high: "bg-rose-100 text-rose-700 border border-rose-200",
};

export default function AddStrategyDialog({
    openPositionRulesEditing,
    closePositionRulesEditing,
    strategyNameEditing,
    descriptionEditing,
    idEditing,
}: {
    openPositionRulesEditing?: Rule[];
    closePositionRulesEditing?: Rule[];
    strategyNameEditing?: string;
    descriptionEditing?: string | null;
    idEditing?: string;
}) {
    const [openPositionRules, setOpenPositionRules] = useState<Rule[]>([]);
    const [closePositionRules, setClosePositionRules] = useState<Rule[]>([]);
    const [strategyName, setStrategyName] = useState("");
    const [description, setDescription] = useState("");
    const [newlyAddedRuleId, setNewlyAddedRuleId] = useState<string | null>(null);
    const [formError, setFormError] = useState<string | null>(null);
    const [showDiscardPrompt, setShowDiscardPrompt] = useState(false);

    const [submittingNewStrategy, setSubmittingNewStrategy] = useState(false);
    const submittingRef = useRef(false);

    const [isDialogOpen, setIsDialogOpen] = useState(false);

    const isEditingMode = Boolean(idEditing);
    const user = { id: "local-user" };

    const dispatch = useAppDispatch();

    const resetToInitial = useCallback(() => {
        setFormError(null);
        setShowDiscardPrompt(false);
        setNewlyAddedRuleId(null);
        if (idEditing) {
            setStrategyName(strategyNameEditing || "");
            setDescription(descriptionEditing || "");
            setOpenPositionRules(openPositionRulesEditing ? [...openPositionRulesEditing] : []);
            setClosePositionRules(closePositionRulesEditing ? [...closePositionRulesEditing] : []);
        } else {
            setStrategyName("");
            setDescription("");
            setOpenPositionRules([]);
            setClosePositionRules([]);
        }
    }, [idEditing, strategyNameEditing, descriptionEditing, openPositionRulesEditing, closePositionRulesEditing]);

    useEffect(() => {
        if (isDialogOpen) {
            resetToInitial();
        }
    }, [isDialogOpen, resetToInitial]);

    const handleCreateNewRule = ({ type }: { type: "open" | "close" }) => {
        const randomId = uuidv4();
        const newRule = {
            id: randomId,
            priority: "medium" as const,
            satisfied: false,
            rule: "New Rule",
        };

        setNewlyAddedRuleId(randomId);
        if (type === "open") {
            setOpenPositionRules((prev) => [...prev, newRule]);
        } else {
            setClosePositionRules((prev) => [...prev, newRule]);
        }
    };

    const handleChangePriority = ({
        id,
        type,
    }: {
        id: string;
        type: "open" | "close";
    }) => {
        const updateRules = (prevRules: Rule[]) =>
            prevRules.map((rule) => {
                if (rule.id === id) {
                    let nextPriority: Rule["priority"];
                    if (rule.priority === "low") {
                        nextPriority = "medium";
                    } else if (rule.priority === "medium") {
                        nextPriority = "high";
                    } else {
                        nextPriority = "low";
                    }
                    return { ...rule, priority: nextPriority };
                }
                return rule;
            });

        if (type === "open") {
            setOpenPositionRules(updateRules);
        } else {
            setClosePositionRules(updateRules);
        }
    };

    const handleChangeRuleName = ({
        id,
        type,
        newName,
    }: {
        id: string;
        type: "open" | "close";
        newName: string;
    }) => {
        const updateRules = (prevRules: Rule[]) =>
            prevRules.map((rule) => {
                if (rule.id === id) {
                    return { ...rule, rule: newName };
                }
                return rule;
            });

        if (type === "open") {
            setOpenPositionRules(updateRules);
        } else {
            setClosePositionRules(updateRules);
        }
    };

    const handleDeleteRule = ({
        id,
        type,
    }: {
        id: string;
        type: "open" | "close";
    }) => {
        if (type === "open") {
            setOpenPositionRules((prevRules) =>
                prevRules.filter((rule) => rule.id !== id)
            );
        } else {
            setClosePositionRules((prevRules) =>
                prevRules.filter((rule) => rule.id !== id)
            );
        }
    };

    const handleSubmitForm = async (e: React.FormEvent) => {
        e.preventDefault();
        if (submittingRef.current) return;

        const trimmedName = strategyName.trim();
        const trimmedDesc = description.trim();
        setFormError(null);

        if (!trimmedName) {
            setFormError("Strategy name is required.");
            toast.error("Strategy name is required");
            return;
        }
        if (closePositionRules.length === 0 && openPositionRules.length === 0) {
            setFormError("Please add at least one entry or exit rule.");
            toast.error("You must provide at least 1 rule");
            return;
        }

        if (isEditingMode) {
            const noChanges =
                trimmedName === (strategyNameEditing || "").trim() &&
                trimmedDesc === (descriptionEditing || "").trim() &&
                JSON.stringify(openPositionRules) === JSON.stringify(openPositionRulesEditing || []) &&
                JSON.stringify(closePositionRules) === JSON.stringify(closePositionRulesEditing || []);
            if (noChanges) {
                setFormError("No changes were made.");
                toast.error("No changes made");
                return;
            }
        }

        submittingRef.current = true;
        setSubmittingNewStrategy(true);
        try {
            if (isEditingMode) {
                const result = await editStrategy({
                    openPositionRules,
                    closePositionRules,
                    userId: user?.id ?? "",
                    strategyName: trimmedName,
                    description: trimmedDesc,
                    id: idEditing ?? "",
                });

                if (result?.success) {
                    dispatch(
                        editStrategyInTheState({
                            openPositionRules,
                            closePositionRules,
                            id: idEditing ?? "",
                            strategyName: trimmedName,
                            description: trimmedDesc,
                        })
                    );
                    toast.success("Strategy edited successfully!");
                    setIsDialogOpen(false);
                } else {
                    const errMsg = result?.error || "Failed to edit strategy";
                    setFormError(errMsg);
                    toast.error(errMsg);
                }
            } else {
                const newId = uuidv4();
                const result = await saveStrategy({
                    openPositionRules,
                    closePositionRules,
                    userId: user?.id ?? "",
                    id: newId,
                    strategyName: trimmedName,
                    description: trimmedDesc,
                });

                if (result?.success) {
                    dispatch(
                        addStrategyToTheState({
                            openPositionRules,
                            closePositionRules,
                            id: newId,
                            strategyName: trimmedName,
                            description: trimmedDesc,
                        })
                    );

                    toast.success("New strategy has been saved successfully!");
                    setIsDialogOpen(false);
                    resetToInitial();
                } else {
                    const errMsg = result?.error || "Failed to save strategy";
                    setFormError(errMsg);
                    toast.error(errMsg);
                }
            }
        } catch (error) {
            const msg = error instanceof Error ? error.message : "Unexpected error occurred. Try again later";
            setFormError(msg);
            toast.error(msg);
        } finally {
            submittingRef.current = false;
            setSubmittingNewStrategy(false);
        }
    };


    const hasUnsavedChanges =
        strategyName !== (idEditing ? strategyNameEditing || "" : "") ||
        description !== (idEditing ? descriptionEditing || "" : "") ||
        JSON.stringify(openPositionRules) !== JSON.stringify(idEditing ? openPositionRulesEditing || [] : []) ||
        JSON.stringify(closePositionRules) !== JSON.stringify(idEditing ? closePositionRulesEditing || [] : []);

    const attemptCloseDialog = () => {
        if (submittingRef.current) return;
        if (hasUnsavedChanges) {
            setShowDiscardPrompt(true);
            return;
        }
        setIsDialogOpen(false);
    };

    return (
        <Dialog
            open={isDialogOpen}
            onOpenChange={(open) => {
                if (open) {
                    setIsDialogOpen(true);
                    return;
                }
                attemptCloseDialog();
            }}
        >
            <DialogTrigger asChild>
                {isEditingMode ? (
                    <button
                        type="button"
                        aria-label={`Edit ${strategyNameEditing || "strategy"}`}
                        className="p-2 rounded-md text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
                    >
                        <Pencil size={16} aria-hidden="true" />
                    </button>
                ) : (
                    <button
                        type="button"
                        className="flex gap-2 items-center text-sm font-medium border border-zinc-200 hover:bg-zinc-50 hover:border-zinc-300 transition-colors px-3 py-2 rounded-md bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
                    >
                        <Plus size={16} aria-hidden="true" />
                        New strategy
                    </button>
                )}
            </DialogTrigger>
            <DialogContent
                aria-busy={submittingNewStrategy}
                onEscapeKeyDown={(e) => {
                    if (submittingRef.current) {
                        e.preventDefault();
                        return;
                    }
                    if (hasUnsavedChanges) {
                        e.preventDefault();
                        setShowDiscardPrompt(true);
                    }
                }}
                onPointerDownOutside={(e) => {
                    if (submittingRef.current) {
                        e.preventDefault();
                        return;
                    }
                    if (hasUnsavedChanges) {
                        e.preventDefault();
                        setShowDiscardPrompt(true);
                    }
                }}
                className="sm:max-w-[640px] flex flex-col max-h-[calc(100dvh-32px)] overflow-hidden p-0 gap-0"
            >
                <form onSubmit={handleSubmitForm} className="flex flex-col flex-1 min-h-0 overflow-hidden">
                <div className="shrink-0 p-5 pb-4 pr-12 border-b border-zinc-200">
                    <DialogHeader>
                        <DialogTitle className="text-lg font-semibold text-zinc-900">
                            {isEditingMode ? "Edit strategy" : "Create new strategy"}
                        </DialogTitle>
                        <DialogDescription className="text-zinc-500 mt-1.5">
                            Define entry and exit conditions for this strategy.
                        </DialogDescription>
                    </DialogHeader>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 space-y-5">
                    {formError && (
                        <div role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                            {formError}
                        </div>
                    )}
                    <div className="space-y-2">
                        <Label htmlFor="strategyName" className="text-sm font-medium text-zinc-700">
                            Strategy name
                        </Label>
                        <Input
                            id="strategyName"
                            name="strategyName"
                            type="text"
                            autoComplete="off"
                            placeholder="E.g., “MACD cross above signal line on 4h chart”…"
                            value={strategyName}
                            onChange={(e) => {
                                setStrategyName(e.target.value);
                                if (formError) setFormError(null);
                            }}
                            className="h-10"
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="description" className="text-sm font-medium text-zinc-700">
                            Description <span className="text-zinc-500 font-normal">(Optional)</span>
                        </Label>
                        <textarea
                            id="description"
                            name="description"
                            autoComplete="off"
                            placeholder="Describe your strategy's goals, timeframe, or key indicators…"
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            className="flex min-h-[72px] w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-800 placeholder:text-zinc-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 resize-none"
                        />
                    </div>

                    <Tabs defaultValue="open" className="w-full">
                        <TabsList className="grid w-full grid-cols-2 h-9 bg-zinc-100 p-0.5 rounded-md mb-4">
                            <TabsTrigger 
                                value="open"
                                className="data-[state=active]:bg-white data-[state=active]:shadow-xs rounded-md transition-colors"
                            >
                                Open rules ({openPositionRules.length})
                            </TabsTrigger>
                            <TabsTrigger 
                                value="close"
                                className="data-[state=active]:bg-white data-[state=active]:shadow-xs rounded-md transition-colors"
                            >
                                Close rules ({closePositionRules.length})
                            </TabsTrigger>
                        </TabsList>

                        <TabsContent value="open" className="mt-0 space-y-4 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400">
                            <div className="flex items-center justify-between">
                                <h3 className="text-sm font-medium text-zinc-900">
                                    Entry conditions
                                </h3>
                                <button
                                    onClick={() => handleCreateNewRule({ type: "open" })}
                                    type="button"
                                    className="flex items-center gap-1.5 text-sm font-medium text-zinc-700 hover:text-zinc-900 transition-colors px-2.5 py-1.5 rounded-md border border-zinc-200 hover:bg-zinc-50"
                                >
                                    <Plus size={14} aria-hidden="true" />
                                    Add rule
                                </button>
                            </div>
                            
                            <div className="border border-zinc-200 rounded-md overflow-hidden">
                                <Table>
                                    <TableHeader className="bg-zinc-50">
                                        <TableRow className="hover:bg-zinc-50 border-b-zinc-200">
                                            <TableHead className="w-[55%] font-medium text-zinc-600 h-10">Rule</TableHead>
                                            <TableHead className="w-[30%] font-medium text-zinc-600 h-10">Priority</TableHead>
                                            <TableHead className="w-[15%] h-10"><span className="sr-only">Actions</span></TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {openPositionRules.length === 0 ? (
                                            <TableRow>
                                                <TableCell colSpan={3} className="h-24 text-center text-zinc-500 text-sm">
                                                    No entry rules yet.
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            openPositionRules.map((rule) => (
                                                <NewRuleForDialog
                                                    key={rule.id}
                                                    rule={rule}
                                                    autoEdit={rule.id === newlyAddedRuleId}
                                                    handleChangePriority={() =>
                                                        handleChangePriority({
                                                            id: rule.id,
                                                            type: "open",
                                                        })
                                                    }
                                                    handleChangeRuleName={(newName: string) => {
                                                        handleChangeRuleName({
                                                            id: rule.id,
                                                            type: "open",
                                                            newName,
                                                        });
                                                        if (newlyAddedRuleId === rule.id) setNewlyAddedRuleId(null);
                                                    }}
                                                    handleDeleteRule={() =>
                                                        handleDeleteRule({
                                                            id: rule.id,
                                                            type: "open",
                                                        })
                                                    }
                                                />
                                            ))
                                        )}
                                    </TableBody>
                                </Table>
                            </div>
                        </TabsContent>

                        <TabsContent value="close" className="mt-0 space-y-4 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400">
                            <div className="flex items-center justify-between">
                                <h3 className="text-sm font-medium text-zinc-900">
                                    Exit conditions
                                </h3>
                                <button
                                    onClick={() => handleCreateNewRule({ type: "close" })}
                                    type="button"
                                    className="flex items-center gap-1.5 text-sm font-medium text-zinc-700 hover:text-zinc-900 transition-colors px-2.5 py-1.5 rounded-md border border-zinc-200 hover:bg-zinc-50"
                                >
                                    <Plus size={14} aria-hidden="true" />
                                    Add rule
                                </button>
                            </div>

                            <div className="border border-zinc-200 rounded-md overflow-hidden">
                                <Table>
                                    <TableHeader className="bg-zinc-50">
                                        <TableRow className="hover:bg-zinc-50 border-b-zinc-200">
                                            <TableHead className="w-[55%] font-medium text-zinc-600 h-10">Rule</TableHead>
                                            <TableHead className="w-[30%] font-medium text-zinc-600 h-10">Priority</TableHead>
                                            <TableHead className="w-[15%] h-10"><span className="sr-only">Actions</span></TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {closePositionRules.length === 0 ? (
                                            <TableRow>
                                                <TableCell colSpan={3} className="h-24 text-center text-zinc-500 text-sm">
                                                    No exit rules yet.
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            closePositionRules.map((rule) => (
                                                <NewRuleForDialog
                                                    key={rule.id}
                                                    rule={rule}
                                                    autoEdit={rule.id === newlyAddedRuleId}
                                                    handleChangePriority={() =>
                                                        handleChangePriority({
                                                            id: rule.id,
                                                            type: "close",
                                                        })
                                                    }
                                                    handleChangeRuleName={(newName: string) => {
                                                        handleChangeRuleName({
                                                            id: rule.id,
                                                            type: "close",
                                                            newName,
                                                        });
                                                        if (newlyAddedRuleId === rule.id) setNewlyAddedRuleId(null);
                                                    }}
                                                    handleDeleteRule={() =>
                                                        handleDeleteRule({
                                                            id: rule.id,
                                                            type: "close",
                                                        })
                                                    }
                                                />
                                            ))
                                        )}
                                    </TableBody>
                                </Table>
                            </div>
                        </TabsContent>
                    </Tabs>
                </div>

                {showDiscardPrompt && (
                    <div className="shrink-0 mx-5 mb-2 flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/90 px-3 py-2">
                        <span className="text-xs font-medium text-amber-950">Discard unsaved changes?</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                            <button
                                type="button"
                                onClick={() => setShowDiscardPrompt(false)}
                                className="rounded-md px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-white/80 transition-colors"
                            >
                                Keep editing
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setShowDiscardPrompt(false);
                                    setIsDialogOpen(false);
                                }}
                                className="rounded-md bg-rose-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-rose-700 transition-colors"
                            >
                                Discard
                            </button>
                        </div>
                    </div>
                )}

                <div className="shrink-0 p-5 py-3 border-t border-zinc-200 bg-zinc-50 flex justify-end gap-2">
                    <CustomButton
                        isBlack={false}
                        type="button"
                        onClick={attemptCloseDialog}
                        disabled={submittingNewStrategy}
                        className="h-10 px-6"
                    >
                        Cancel
                    </CustomButton>
                    <CustomButton
                        isBlack
                        type="submit"
                        disabled={submittingNewStrategy}
                        className="h-10 px-6"
                    >
                        {submittingNewStrategy
                            ? "Saving…"
                            : isEditingMode
                            ? "Save changes"
                            : "Create strategy"}
                    </CustomButton>
                </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}
