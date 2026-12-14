"use client";

import { useState, useId } from "react";
import { UseFormReturn } from "react-hook-form";
import { z } from "zod";
import { Plus, X, ChevronDown, ChevronUp, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { newTradeFormSchema } from "@/zodSchema/schema";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { addCustomFieldName, removeCustomFieldName } from "@/server/actions/user";

type FormType = z.infer<typeof newTradeFormSchema>;
type CustomFieldsKey = "openOtherDetails" | "closeOtherDetails";

interface CustomFieldsSectionProps {
    form: UseFormReturn<FormType>;
    fieldKey: CustomFieldsKey;
    title?: string;
    userFieldNames: string[]; // Field names from user settings
    onFieldNamesChange?: () => void; // Callback to refresh field names
}

export const CustomFieldsSection = ({ 
    form, 
    fieldKey,
    title = "Custom fields",
    userFieldNames,
    onFieldNamesChange
}: CustomFieldsSectionProps) => {
    const baseId = useId();
    const [isExpanded, setIsExpanded] = useState(false);
    const [newFieldName, setNewFieldName] = useState("");
    const [isAdding, setIsAdding] = useState(false);
    const [isRemoving, setIsRemoving] = useState<string | null>(null);
    const [confirmRemoveField, setConfirmRemoveField] = useState<string | null>(null);

    const { watch, setValue } = form;
    const otherDetails = watch(fieldKey) || {};

    // Determine field type from fieldKey
    const fieldType = fieldKey === "openOtherDetails" ? "open" : "close";

    // Filter out internal system tracking keys from user-editable custom fields
    const INTERNAL_KEYS = new Set(["initialQty", "initialEntryPrice"]);
    const allFieldNames = [
        ...new Set([...userFieldNames, ...Object.keys(otherDetails)]),
    ].filter((name) => !INTERNAL_KEYS.has(name));

    const handleAddField = async () => {
        const trimmedName = newFieldName.trim();
        if (!trimmedName || isAdding) return;
        
        if (INTERNAL_KEYS.has(trimmedName)) {
            toast.error(`"${trimmedName}" is reserved for system tracking.`);
            return;
        }
        if (allFieldNames.includes(trimmedName)) {
            toast.info(`Custom field "${trimmedName}" already exists.`);
            setNewFieldName("");
            return;
        }

        setIsAdding(true);
        try {
            const result = await addCustomFieldName(fieldType, trimmedName);
            if (result.success) {
                setValue(fieldKey, {
                    ...otherDetails,
                    [trimmedName]: "",
                }, { shouldDirty: true });
                
                setNewFieldName("");
                onFieldNamesChange?.();
            } else {
                toast.error("Failed to add custom field.");
            }
        } catch {
            toast.error("Failed to add custom field.");
        } finally {
            setIsAdding(false);
        }
    };

    const handleRemoveField = async (fieldName: string) => {
        if (isRemoving) return;
        setIsRemoving(fieldName);
        try {
            const result = await removeCustomFieldName(fieldType, fieldName);
            if (result.success) {
                const rest = Object.fromEntries(
                    Object.entries(otherDetails).filter(([key]) => key !== fieldName)
                );
                setValue(fieldKey, rest, { shouldDirty: true });
                setConfirmRemoveField(null);
                onFieldNamesChange?.();
            } else {
                toast.error(`Failed to remove "${fieldName}".`);
            }
        } catch {
            toast.error(`Failed to remove "${fieldName}".`);
        } finally {
            setIsRemoving(null);
        }
    };

    const handleUpdateFieldValue = (fieldName: string, value: string) => {
        setValue(fieldKey, {
            ...otherDetails,
            [fieldName]: value,
        }, { shouldDirty: true });
    };

    return (
        <div className="border border-zinc-200 rounded-lg overflow-hidden">
            {/* Header - clickable to expand/collapse */}
            <button
                type="button"
                aria-expanded={isExpanded}
                onClick={() => setIsExpanded(!isExpanded)}
                className="w-full flex items-center justify-between px-4 py-3 bg-zinc-50 hover:bg-zinc-100 transition-colors"
            >
                <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-zinc-700">
                        {title}
                    </span>
                    {allFieldNames.length > 0 && (
                        <span className="bg-zinc-200/80 text-zinc-700 text-xs font-mono font-medium tabular-nums px-2 py-0.5 rounded-full">
                            {allFieldNames.length}
                        </span>
                    )}
                </div>
                {isExpanded ? (
                    <ChevronUp className="h-4 w-4 text-zinc-500" aria-hidden="true" />
                ) : (
                    <ChevronDown className="h-4 w-4 text-zinc-500" aria-hidden="true" />
                )}
            </button>

            {/* Expandable content */}
            {isExpanded && (
                <div className="p-4 space-y-4">
                    {/* Existing fields */}
                    {allFieldNames.length > 0 && (
                        <div className="space-y-2">
                            {allFieldNames.map((fieldName, idx) => {
                                const inputId = `${baseId}-field-${idx}`;
                                const isConfirming = confirmRemoveField === fieldName;
                                return (
                                    <div key={fieldName} className="flex items-center gap-2">
                                        <div className="flex-1 flex gap-2 items-center">
                                            <Label htmlFor={inputId} className="w-1/3 text-sm text-zinc-600 truncate">
                                                {fieldName}:
                                            </Label>
                                            <div className="w-2/3">
                                                <Input
                                                    id={inputId}
                                                    value={otherDetails[fieldName] || ""}
                                                    onChange={(e) => handleUpdateFieldValue(fieldName, e.target.value)}
                                                    placeholder="Enter value"
                                                    className="text-sm"
                                                />
                                            </div>
                                        </div>
                                        {isConfirming ? (
                                            <div className="flex items-center gap-1 shrink-0">
                                                <button
                                                    type="button"
                                                    onClick={() => setConfirmRemoveField(null)}
                                                    disabled={isRemoving === fieldName}
                                                    className="px-2 py-1 text-xs rounded border border-zinc-200 text-zinc-600 hover:bg-zinc-100"
                                                >
                                                    Keep
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveField(fieldName)}
                                                    disabled={isRemoving === fieldName}
                                                    className="px-2 py-1 text-xs rounded bg-rose-700 text-white hover:bg-rose-800"
                                                >
                                                    {isRemoving === fieldName ? "…" : "Remove"}
                                                </button>
                                            </div>
                                        ) : (
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                aria-label={`Remove custom field ${fieldName} from all trades`}
                                                title={`Remove "${fieldName}" from global settings`}
                                                onClick={() => setConfirmRemoveField(fieldName)}
                                                disabled={isRemoving === fieldName}
                                                className="h-8 w-8 text-zinc-500 hover:text-rose-700 shrink-0"
                                            >
                                                {isRemoving === fieldName ? (
                                                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                                                ) : (
                                                    <X className="h-4 w-4" aria-hidden="true" />
                                                )}
                                            </Button>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {/* Add new field */}
                    <div className="pt-2 border-t border-zinc-100">
                        <Label htmlFor={`${baseId}-new-field`} className="text-xs text-zinc-500 mb-2 block">
                            Add new field
                        </Label>
                        <div className="flex items-center gap-2">
                            <Input
                                id={`${baseId}-new-field`}
                                value={newFieldName}
                                onChange={(e) => setNewFieldName(e.target.value)}
                                placeholder="Field name (e.g., Fees, Commission)"
                                spellCheck={false}
                                autoComplete="off"
                                className="flex-1 text-sm placeholder:text-zinc-500"
                                onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                        e.preventDefault();
                                        handleAddField();
                                    }
                                }}
                            />
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={handleAddField}
                                disabled={!newFieldName.trim() || isAdding}
                                className="shrink-0"
                            >
                                {isAdding ? (
                                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                                ) : (
                                    <>
                                        <Plus className="h-4 w-4 mr-1" aria-hidden="true" />
                                        Add
                                    </>
                                )}
                            </Button>
                        </div>
                    </div>

                    {/* Help text */}
                    {allFieldNames.length === 0 && (
                        <p className="text-xs text-zinc-500">
                            Add custom fields to track additional details. They&apos;ll appear on all new trades.
                        </p>
                    )}
                </div>
            )}
        </div>
    );
};
