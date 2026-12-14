"use client";

import Link from "next/link";
import { Controller, UseFormReturn } from "react-hook-form";
import { z } from "zod";

import { newTradeFormSchema } from "@/zodSchema/schema";
import { Strategy } from "@/types/strategies.types";
import { Rule } from "@/types/dbSchema.types";
import { Label } from "../ui/label";
import {
    Select,
    SelectContent,
    SelectGroup,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "../ui/select";
import { StrategyRules } from "./StrategyRules";

interface StrategyTabProps {
    form: UseFormReturn<z.infer<typeof newTradeFormSchema>>;
    strategies: Strategy[];
    selectedStrategyId: string;
    checkedOpenRules: string[];
    checkedCloseRules: string[];
    onStrategyChange: (value: string) => void;
    onOpenRuleToggle: (ruleId: string, rule: Rule) => void;
    onCloseRuleToggle: (ruleId: string, rule: Rule) => void;
}

export const StrategyTab = ({
    form,
    strategies,
    selectedStrategyId,
    checkedOpenRules,
    checkedCloseRules,
    onStrategyChange,
    onOpenRuleToggle,
    onCloseRuleToggle,
}: StrategyTabProps) => {
    const { control, formState: { errors } } = form;
    const selectedStrategy = strategies.find(s => s.id === selectedStrategyId);

    return (
        <div className="flex flex-col divide-y divide-zinc-200/80">
            {/* Strategy Selection */}
            <div className="pb-5">
                <div className="flex items-center justify-between mb-2">
                    <Label htmlFor="strategyName" className="text-xs font-medium text-zinc-700">
                        Select strategy
                    </Label>
                    <span className="text-xs text-zinc-500">
                        Optional
                    </span>
                </div>
                
                {strategies.length === 0 ? (
                    <div className="rounded-md border border-dashed border-zinc-300 p-3 text-sm text-zinc-600 text-center space-y-2">
                        <p>No strategies yet.</p>
                        <Link
                            href="/private/strategies"
                            className="inline-block text-xs font-semibold text-zinc-900 underline underline-offset-4 hover:text-zinc-700"
                        >
                            Create one in Strategies
                        </Link>
                    </div>
                ) : (
                    <Controller
                        name="strategyId"
                        control={control}
                        render={({ field }) => (
                            <Select
                                onValueChange={(value) => {
                                    const nextId = value === "none" ? "" : value;
                                    field.onChange(nextId || null);
                                    form.setValue("strategyName", strategies.find(s => s.id === nextId)?.strategyName || "");
                                    onStrategyChange(nextId);
                                }}
                                value={selectedStrategy ? selectedStrategy.id : "none"}
                            >
                                <SelectTrigger id="strategyName" className="h-9 w-full text-sm border-zinc-200">
                                    <SelectValue placeholder="Select a strategy" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectGroup>
                                        <SelectItem value="none">
                                            None (no strategy)
                                        </SelectItem>
                                        {strategies.map((strategy) => (
                                            <SelectItem
                                                key={strategy.id}
                                                value={strategy.id}>
                                                {strategy.strategyName}
                                            </SelectItem>
                                        ))}
                                    </SelectGroup>
                                </SelectContent>
                            </Select>
                        )}
                    />
                )}
                {errors.strategyId && (
                    <p className="text-rose-700 text-xs mt-1">
                        {errors.strategyId.message}
                    </p>
                )}
                {errors.strategyName && (
                    <p className="text-rose-700 text-xs mt-1">
                        {errors.strategyName.message}
                    </p>
                )}
            </div>

            {/* Strategy Rules */}
            {selectedStrategy && (
                <div className="pt-5">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 mb-3">
                        Checklist for &quot;{selectedStrategy.strategyName}&quot;
                    </h3>
                    <StrategyRules
                        strategy={selectedStrategy}
                        checkedOpenRules={checkedOpenRules}
                        checkedCloseRules={checkedCloseRules}
                        onOpenRuleToggle={onOpenRuleToggle}
                        onCloseRuleToggle={onCloseRuleToggle}
                    />
                </div>
            )}
        </div>
    );
};
