"use client";

import { Strategy } from "@/types/strategies.types";
import { Rule } from "@/types/dbSchema.types";
import {
    Table,
    TableHeader,
    TableRow,
    TableHead,
    TableBody,
    TableCell,
} from "../ui/table";
import { Checkbox } from "../ui/checkbox";

const priorityColors = {
    high: "bg-rose-50 text-rose-700 border border-rose-200",
    medium: "bg-amber-50 text-amber-800 border border-amber-200",
    low: "bg-emerald-50 text-emerald-700 border border-emerald-200",
};

interface StrategyRulesProps {
    strategy: Strategy;
    checkedOpenRules: string[];
    checkedCloseRules: string[];
    onOpenRuleToggle: (ruleId: string, rule: Rule) => void;
    onCloseRuleToggle: (ruleId: string, rule: Rule) => void;
}

export const StrategyRules = ({
    strategy,
    checkedOpenRules,
    checkedCloseRules,
    onOpenRuleToggle,
    onCloseRuleToggle,
}: StrategyRulesProps) => {
    return (
        <div className="space-y-4">
            {/* Open Position Rules */}
            {strategy.openPositionRules.length > 0 && (
                <div className="space-y-2">
                    <h3 className="font-semibold text-sm text-zinc-800">
                        Open Position Rules
                    </h3>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="w-10">Done</TableHead>
                                <TableHead>Name</TableHead>
                                <TableHead>Priority</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {strategy.openPositionRules.map((rule) => (
                                <TableRow key={rule.id}>
                                    <TableCell className="w-[5%]">
                                        <Checkbox
                                            aria-label={`Open rule: ${rule.rule}`}
                                            checked={checkedOpenRules.includes(rule.id)}
                                            onCheckedChange={() => onOpenRuleToggle(rule.id, rule)}
                                        />
                                    </TableCell>
                                    <TableCell className="w-[70%] text-sm text-zinc-700">
                                        {rule.rule}
                                    </TableCell>
                                    <TableCell className="w-[25%]">
                                        <span
                                            className={`${priorityColors[rule.priority]
                                                } inline-flex items-center px-2 py-0.5 rounded text-xs font-medium capitalize`}>
                                            {rule.priority}
                                        </span>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            )}

            {/* Close Position Rules */}
            {strategy.closePositionRules.length > 0 && (
                <div className="space-y-2">
                    <h3 className="font-semibold text-sm text-zinc-800">
                        Close Position Rules
                    </h3>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="w-10">Done</TableHead>
                                <TableHead>Name</TableHead>
                                <TableHead>Priority</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {strategy.closePositionRules.map((rule) => (
                                <TableRow key={rule.id}>
                                    <TableCell className="w-[5%]">
                                        <Checkbox
                                            aria-label={`Close rule: ${rule.rule}`}
                                            checked={checkedCloseRules.includes(rule.id)}
                                            onCheckedChange={() => onCloseRuleToggle(rule.id, rule)}
                                        />
                                    </TableCell>
                                    <TableCell className="w-[70%] text-sm text-zinc-700">
                                        {rule.rule}
                                    </TableCell>
                                    <TableCell className="w-[25%]">
                                        <span
                                            className={`${priorityColors[rule.priority]
                                                } inline-flex items-center px-2 py-0.5 rounded text-xs font-medium capitalize`}>
                                            {rule.priority}
                                        </span>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            )}
        </div>
    );
};