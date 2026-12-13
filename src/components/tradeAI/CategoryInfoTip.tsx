"use client";

import React from "react";
import { Category } from "@/types/tradeAI.types";
import { DollarSign, BarChart3, Clock, ShieldCheck } from "lucide-react";

interface CategoryInfoTipProps {
    category: Category;
}

const CATEGORY_DETAILS: Record<
    Category,
    {
        title: string;
        badge: string;
        badgeType: "rule" | "ai";
        description: string;
        icon: React.ReactNode;
    }
> = {
    moneyManagement: {
        title: "Money Management",
        badge: "Rule Engine",
        badgeType: "rule",
        description: "Evaluates Long vs Short win rates and calculates minimum Risk-to-Reward ratio (R:R).",
        icon: <DollarSign className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />,
    },
    instruments: {
        title: "Instruments",
        badge: "Rule Engine",
        badgeType: "rule",
        description: "Ranks Top 3 profitable assets & Worst 3 loss-making assets with potential savings.",
        icon: <BarChart3 className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />,
    },
    timeManagement: {
        title: "Time Management",
        badge: "AI Analysis",
        badgeType: "ai",
        description: "Analyzes 3-hour trading time windows to uncover optimal hours & behavioral patterns.",
        icon: <Clock className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />,
    },
};

export default function CategoryInfoTip({ category }: CategoryInfoTipProps) {
    const details = CATEGORY_DETAILS[category];

    if (!details) return null;

    return (
        <div className="mx-4 mb-2 flex items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs md:mx-8">
            <div className="flex min-w-0 items-center gap-2">
                <div className="shrink-0 rounded-md border border-zinc-200 bg-white p-1">
                    {details.icon}
                </div>
                <span className="shrink-0 text-xs font-semibold text-zinc-900">
                    {details.title}:
                </span>
                <span className="truncate text-xs text-zinc-600">
                    {details.description}
                </span>
            </div>
            {details.badgeType === "ai" ? (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
                    <Clock className="h-3 w-3 text-amber-700" aria-hidden="true" />
                    {details.badge}
                </span>
            ) : (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800">
                    <ShieldCheck className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                    {details.badge}
                </span>
            )}
        </div>
    );
}
