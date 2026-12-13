"use client";

import { TableRow, TableCell } from "@/components/ui/table";

import { rulesStyle } from "./AddStrategyDialog";
import { Rule } from "@/types/dbSchema.types";
import { Trash2, X, Check, Pencil } from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { toast } from "sonner";
import { Input } from "../ui/input";

type NewRuleForDialogProps = {
    rule: Rule;
    autoEdit?: boolean;
    handleChangePriority: () => void;
    handleDeleteRule: () => void;
    handleChangeRuleName: (newName: string) => void;
};

export default function NewRuleForDialog({
    rule,
    autoEdit = false,
    handleChangePriority,
    handleChangeRuleName,
    handleDeleteRule,
}: NewRuleForDialogProps) {
    const [isEditingName, setIsEditingName] = useState(autoEdit);
    const [newName, setNewName] = useState(rule.rule || "");
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (!isEditingName) {
            setNewName(rule.rule || "");
        }
    }, [rule.rule, isEditingName]);

    useEffect(() => {
        if (isEditingName && inputRef.current) {
            inputRef.current.focus();
            inputRef.current.select();
        }
    }, [isEditingName]);

    const handleSaveNewName = (e?: React.MouseEvent | React.KeyboardEvent) => {
        e?.preventDefault();
        e?.stopPropagation();

        const trimmedName = newName.trim();
        if (trimmedName === (rule.rule || "").trim()) {
            setIsEditingName(false);
        } else if (trimmedName.length > 0) {
            handleChangeRuleName(trimmedName);
            setIsEditingName(false);
        } else {
            toast.error("Rule description cannot be empty.");
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === "Enter") {
            e.preventDefault();
            handleSaveNewName(e);
        } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            setNewName(rule.rule || "");
            setIsEditingName(false);
        }
    };

    const handleInputBlur = () => {
        const trimmedName = newName.trim();
        if (trimmedName.length > 0 && trimmedName !== (rule.rule || "").trim()) {
            handleChangeRuleName(trimmedName);
        } else if (trimmedName.length === 0) {
            setNewName(rule.rule || "");
        }
        setIsEditingName(false);
    };

    return (
        <TableRow className="group hover:bg-zinc-50 border-b-zinc-100 transition-colors">
            <TableCell className="py-3">
                {isEditingName ? (
                    <div className="flex items-center gap-2 w-full">
                        <Input
                            ref={inputRef}
                            aria-label="Rule description"
                            value={newName}
                            onChange={(e) => setNewName(e.target.value)}
                            onKeyDown={handleKeyDown}
                            onBlur={handleInputBlur}
                            type="text"
                            placeholder="Enter rule description"
                            className="h-8 text-sm"
                        />
                        <div className="flex items-center gap-1">
                            <button
                                type="button"
                                aria-label="Save rule name"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={handleSaveNewName}
                                className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-md transition-colors"
                                title="Save"
                            >
                                <Check size={14} aria-hidden="true" />
                            </button>
                            <button
                                type="button"
                                aria-label="Cancel rule name edit"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => {
                                    setNewName(rule.rule || "");
                                    setIsEditingName(false);
                                }}
                                className="p-1.5 text-zinc-500 hover:text-zinc-800 hover:bg-zinc-100 rounded-md transition-colors"
                                title="Cancel"
                            >
                                <X size={14} aria-hidden="true" />
                            </button>
                        </div>
                    </div>
                ) : (
                    <button
                        type="button"
                        onClick={() => setIsEditingName(true)}
                        aria-label={`Edit rule: ${rule.rule}`}
                        className="flex w-full items-center gap-2 py-1 px-2 rounded-md text-left hover:bg-zinc-100 transition-colors group/text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
                    >
                        <span className="text-[13px] text-zinc-700 truncate">
                            {rule.rule}
                        </span>
                        <Pencil size={12} className="shrink-0 opacity-0 group-hover/text:opacity-100 text-zinc-400" aria-hidden="true" />
                    </button>
                )}
            </TableCell>

            <TableCell className="py-3">
                <button
                    type="button"
                    onClick={handleChangePriority}
                    title="Click to cycle priority"
                    aria-label={`Change priority. Current priority: ${rule.priority}. Click to cycle.`}
                    className={`
                        inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-medium transition-colors select-none
                        ${rulesStyle[rule.priority]}
                        hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400
                    `}
                >
                    <span className={`w-1.5 h-1.5 rounded-full ${
                        rule.priority === 'high' ? 'bg-rose-600' : 
                        rule.priority === 'medium' ? 'bg-amber-500' : 
                        'bg-emerald-600'
                    }`} aria-hidden="true" />
                    {rule.priority.charAt(0).toUpperCase() + rule.priority.slice(1)}
                </button>
            </TableCell>

            <TableCell className="py-3 text-right">
                <button
                    type="button"
                    onClick={handleDeleteRule}
                    aria-label={`Delete rule: ${rule.rule}`}
                    className="p-2 text-zinc-500 hover:text-rose-700 hover:bg-rose-50 rounded-md transition-colors opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                >
                    <Trash2 size={16} aria-hidden="true" />
                </button>
            </TableCell>
        </TableRow>
    );
}
