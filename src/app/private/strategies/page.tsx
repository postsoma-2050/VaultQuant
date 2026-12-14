"use client";

import { CustomButton } from "@/components/CustomButton";
import AddStrategyDialog from "@/components/strategies/AddStrategyDialog";
import SearchStrategy from "@/components/strategies/SearchStrategy";
import SlidingTabs from "@/components/strategies/SlidingTabs";
import StrategyPageClientSideRenderig from "@/components/strategies/StrategyPageClientSideRenderig";
import { useState, useCallback, useEffect } from "react";
import { useAppSelector } from "@/redux/store";

export default function StrategiesPage() {
    const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
    const strategies = useAppSelector((state) => state.strategies.strategies);

    useEffect(() => {
        document.title = "Strategies · VaultQuant";
    }, []);

    const handleCardOpenChange = useCallback((id: string, open: boolean) => {
        setCollapsedIds((prev) => ({ ...prev, [id]: !open }));
    }, []);

    const allCollapsed = strategies.length > 0 && strategies.every((s) => Boolean(collapsedIds[s.id]));

    const handleToggleAll = () => {
        const nextCollapsed = !allCollapsed;
        const nextMap: Record<string, boolean> = {};
        for (const s of strategies) {
            nextMap[s.id] = nextCollapsed;
        }
        setCollapsedIds(nextMap);
    };

    return (
        <div className="flex h-full min-h-0 flex-col">
            <div className="shrink-0 px-4 pt-4 border-b border-zinc-200">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 text-balance">Strategies</h1>
                    <AddStrategyDialog />
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <SlidingTabs />

                    <div className="flex min-w-0 items-center gap-2 pb-2">
                        <SearchStrategy />
                        {strategies.length >= 3 && (
                            <CustomButton
                                isBlack={false}
                                type="button"
                                className="h-8 px-2.5 text-[13px]"
                                onClick={handleToggleAll}
                            >
                                {allCollapsed ? "Show all" : "Hide all"}
                            </CustomButton>
                        )}
                    </div>

                </div>
            </div>
            <StrategyPageClientSideRenderig collapsedIds={collapsedIds} onCardOpenChange={handleCardOpenChange} />
        </div >
    );
}
