"use client";

import React from "react";
import StrategyCard from "./Strategy";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { setSearchQuery } from "@/redux/slices/strategySlice";

export default function StrategyPageClientSideRenderig({
    collapsedIds = {},
    onCardOpenChange,
}: {
    collapsedIds?: Record<string, boolean>;
    onCardOpenChange?: (id: string, open: boolean) => void;
}) {
    const dispatch = useAppDispatch();
    const { strategies: localStrategies, searchQuery } = useAppSelector(
        (state) => state.strategies
    );

    const normalizedQuery = searchQuery.trim().toLowerCase();

    // Filter strategies by name, description, or rule text
    const filteredStrategies = localStrategies.filter((strategy) => {
        if (!normalizedQuery) return true;
        if (strategy.strategyName.toLowerCase().includes(normalizedQuery)) return true;
        if ((strategy.description || "").toLowerCase().includes(normalizedQuery)) return true;
        return (
            strategy.openPositionRules.some((r) => (r.rule || "").toLowerCase().includes(normalizedQuery)) ||
            strategy.closePositionRules.some((r) => (r.rule || "").toLowerCase().includes(normalizedQuery))
        );
    });

    return (
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3">
            {filteredStrategies.length > 0 ? (
                filteredStrategies.map((strategy) => (
                    <StrategyCard
                        key={strategy.id}
                        strategy={strategy}
                        open={!collapsedIds[strategy.id]}
                        onOpenChange={(open) => onCardOpenChange?.(strategy.id, open)}
                    />
                ))
            ) : (
                <div className="rounded-lg border border-dashed border-zinc-200 bg-white py-12 text-center text-sm text-zinc-600 space-y-2">
                    <p>
                        {searchQuery
                            ? `No strategies found matching "${searchQuery}"`
                            : "No strategies yet. Add your first set of entry and exit rules."}
                    </p>
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => dispatch(setSearchQuery(""))}
                            className="text-xs font-medium text-zinc-800 underline hover:text-zinc-950"
                        >
                            Clear search
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}
