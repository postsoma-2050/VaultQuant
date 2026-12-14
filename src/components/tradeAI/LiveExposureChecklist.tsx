"use client";

import React, { useEffect, useRef, useState } from "react";
import { LiveChecklistItem, PortfolioRiskSummary, OpenPositionPayload } from "@/types/tradeAI.types";
import { ShieldCheck, AlertTriangle, AlertOctagon, Activity, ChevronDown, ChevronUp, TrendingUp, TrendingDown } from "lucide-react";

interface LiveExposureChecklistProps {
    checklist?: LiveChecklistItem[];
    portfolioSummary?: PortfolioRiskSummary | null;
    openPositions?: OpenPositionPayload[] | null;
}

export default function LiveExposureChecklist({
    checklist,
    portfolioSummary,
    openPositions,
}: LiveExposureChecklistProps) {
    const [isExpanded, setIsExpanded] = useState(false);
    const userToggledRef = useRef(false);

    // Auto-expand when high-risk or warning items are present unless user manually collapsed
    useEffect(() => {
        if (userToggledRef.current || !checklist || checklist.length === 0) return;
        if (checklist.some((item) => item.status === "danger" || item.status === "warning")) {
            setIsExpanded(true);
        }
    }, [checklist]);

    // Filter valid checklist items
    const hasItems = checklist && checklist.length > 0;
    const activePositionsCount = openPositions ? openPositions.length : (portfolioSummary?.totalOpenPositions || 0);

    // If there are no open positions and no specific AI risk items, do NOT render a dummy 0-position card to save space!
    if (!hasItems && activePositionsCount === 0) {
        return null;
    }

    const items = checklist || [];
    const canExpand = items.length > 0;
    const pnl = portfolioSummary?.totalUnrealizedPnL;
    const isProfit = pnl != null && pnl > 0;
    const isLoss = pnl != null && pnl < 0;

    const formatSignedDollars = (val: number) => {
        const formatted = Math.abs(val).toLocaleString("en-US", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        });
        if (val > 0) return `+$${formatted}`;
        if (val < 0) return `-$${formatted}`;
        return `$${formatted}`;
    };

    return (
        <div className="mx-4 mb-2 rounded-lg border border-zinc-200 bg-white text-zinc-900 md:mx-8">
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <div className="shrink-0 rounded-md border border-zinc-200 bg-zinc-50 p-1 text-zinc-700">
                        <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                    </div>
                    <span className="truncate font-semibold text-zinc-900">
                        Exposure &amp; Risk Checklist
                    </span>

                    {portfolioSummary && portfolioSummary.totalOpenPositions > 0 && (
                        <div className="hidden flex-wrap items-center gap-2 border-l border-zinc-200 pl-2 text-xs tabular-nums text-zinc-600 sm:flex">
                            <span>{portfolioSummary.totalOpenPositions} Open</span>
                            <span aria-hidden="true">·</span>
                            <span>
                                Value:{" "}
                                {portfolioSummary.totalPositionValue == null
                                    ? "Unavailable"
                                    : `$${portfolioSummary.totalPositionValue.toLocaleString("en-US", {
                                          minimumFractionDigits: 2,
                                          maximumFractionDigits: 2,
                                      })}`}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span
                                className={`flex items-center gap-0.5 font-semibold ${
                                    pnl == null
                                        ? "text-zinc-600"
                                        : isProfit
                                        ? "text-emerald-700"
                                        : isLoss
                                        ? "text-rose-700"
                                        : "text-zinc-700"
                                }`}
                            >
                                {pnl != null && pnl !== 0 && (isProfit ? <TrendingUp className="h-3 w-3" aria-hidden="true" /> : <TrendingDown className="h-3 w-3" aria-hidden="true" />)}
                                {pnl == null ? "P/L unavailable" : formatSignedDollars(pnl)}
                            </span>
                            {Boolean(portfolioSummary.unpricedPositions) && (
                                <span className="text-zinc-500">
                                    {portfolioSummary.unpricedPositions} unpriced
                                </span>
                            )}
                        </div>
                    )}
                </div>

                {canExpand ? (
                    <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() => {
                            userToggledRef.current = true;
                            setIsExpanded(!isExpanded);
                        }}
                        className="flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
                    >
                        {isExpanded ? "Hide Details" : `Risk Diagnosis (${items.length})`}
                        {isExpanded ? <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />}
                    </button>
                ) : (
                    <span className="shrink-0 text-xs text-zinc-500">
                        No risk alerts
                    </span>
                )}
            </div>

            {isExpanded && canExpand && (
                <div
                    className={`grid grid-cols-1 gap-2.5 rounded-b-lg border-t border-zinc-200 bg-zinc-50 px-3 pb-3 pt-2 text-xs ${
                        items.length === 2 || items.length === 4
                            ? "md:grid-cols-2"
                            : "md:grid-cols-2 lg:grid-cols-3"
                    }`}
                >
                    {items.map((item, idx) => {
                        const isSafe = item.status === "safe";
                        const isWarning = item.status === "warning";
                        const statusLabel = isSafe ? "Safe" : isWarning ? "Warning" : "High Risk";

                        return (
                            <div
                                key={idx}
                                className={`flex items-start gap-2 rounded-lg border p-2.5 text-xs ${
                                    isSafe
                                        ? "border-emerald-200 bg-emerald-50/70 text-emerald-950"
                                        : isWarning
                                        ? "border-amber-200 bg-amber-50/70 text-amber-950"
                                        : "border-rose-200 bg-rose-50/70 text-rose-950"
                                }`}
                            >
                                <div className="mt-0.5 shrink-0">
                                    {isSafe ? (
                                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                                    ) : isWarning ? (
                                        <AlertTriangle className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
                                    ) : (
                                        <AlertOctagon className="h-3.5 w-3.5 text-rose-700" aria-hidden="true" />
                                    )}
                                </div>
                                <div className="min-w-0 flex-1 space-y-0.5">
                                    <div className="flex items-start justify-between gap-2">
                                        <span className="text-xs font-semibold leading-snug text-zinc-900 whitespace-normal break-words">
                                            {item.title}
                                        </span>
                                        <span
                                            className={`shrink-0 rounded px-1.5 py-0.5 text-xs font-medium ${
                                                isSafe
                                                    ? "bg-emerald-100 text-emerald-800"
                                                    : isWarning
                                                    ? "bg-amber-100 text-amber-800"
                                                    : "bg-rose-100 text-rose-800"
                                            }`}
                                        >
                                            {statusLabel}
                                        </span>
                                    </div>
                                    <p className="text-xs leading-snug text-zinc-700">
                                        {item.message}
                                    </p>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
