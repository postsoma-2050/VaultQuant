"use client";
import React from "react";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import { setActiveTab } from "@/redux/slices/strategySlice";

const SlidingTabs: React.FC = () => {
    const dispatch = useAppDispatch();
    const activeTab = useAppSelector((state) => state.strategies.activeTab);

    const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
            e.preventDefault();
            dispatch(setActiveTab(activeTab === "rules" ? "history" : "rules"));
        }
    };

    return (
        <div
            role="tablist"
            aria-label="Strategy detail view"
            onKeyDown={handleKeyDown}
            className="inline-flex h-8 rounded-md bg-zinc-100 p-0.5 border border-zinc-200"
        >
            <button
                type="button"
                role="tab"
                aria-selected={activeTab === "rules"}
                onClick={() => dispatch(setActiveTab("rules"))}
                className={`h-7 px-3 text-[13px] font-medium rounded-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 ${
                    activeTab === "rules"
                        ? "bg-white text-zinc-900 shadow-xs"
                        : "text-zinc-600 hover:text-zinc-900"
                }`}
            >
                Rules
            </button>
            <button
                type="button"
                role="tab"
                aria-selected={activeTab === "history"}
                onClick={() => dispatch(setActiveTab("history"))}
                className={`h-7 px-3 text-[13px] font-medium rounded-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400 ${
                    activeTab === "history"
                        ? "bg-white text-zinc-900 shadow-xs"
                        : "text-zinc-600 hover:text-zinc-900"
                }`}
            >
                History
            </button>
        </div>
    );
};
export default SlidingTabs;
