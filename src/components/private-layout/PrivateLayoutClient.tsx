"use client";

import { ReactNode, useEffect, useRef, useState } from "react";
import { Toaster } from "sonner";
import { useAppDispatch, useAppSelector } from "@/redux/store";
import {
    setInitialMonthViewSummary,
    setInitialTotalOfParticularYearSummary,
    setInitialYearViewSummary,
    setListOfTrades,
    setTradeDetailsForEachDay,
} from "@/redux/slices/tradeRecordsSlice";
import { setStrategyState } from "@/redux/slices/strategySlice";
import { Trades } from "@/types";
import { Strategy } from "@/types/strategies.types";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
    Calendar as CalendarIcon,
    History as HistoryIcon,
    Target,
    BarChart2,
    BookOpen,
    FileText,
    ExternalLink,
    Github,
    Lightbulb,
    PanelLeftClose,
    PanelLeftOpen,
    Upload
} from "lucide-react";
import { VaultQuantLogo } from "@/components/icons";
import { getTradeSummary } from "@/features/calendar/getTradeSummary";
import { getTradeDetailsForEachDay } from "@/features/calendar/getTradeDetailsForEachDay";
import ImportExportModal from "@/components/import-export/ImportExportModal";

interface PrivateLayoutClientProps {
    children: ReactNode;
    initialTradeRecords: Trades[];
    initialStrategies: Strategy[];
}

export default function PrivateLayoutClient({
    children,
    initialTradeRecords,
    initialStrategies,
}: PrivateLayoutClientProps) {
    const dispatch = useAppDispatch();
    const pathname = usePathname();
    const [isCollapsed, setIsCollapsed] = useState(false);
    const [isImportModalOpen, setIsImportModalOpen] = useState(false);
    const strategiesInitialized = useRef(false);

    const currentTradesInStore = useAppSelector((state) => state.tradeRecords.listOfTrades);
    const currentStrategiesInStore = useAppSelector((state) => state.strategies.strategies);

    useEffect(() => {

        // Only initialize Redux store on initial mount or when store is empty
        if (currentTradesInStore === null) {
            dispatch(setListOfTrades(initialTradeRecords));
        }

        if (!strategiesInitialized.current) {
            strategiesInitialized.current = true;
            // Do not restore server props after an in-session strategy deletion.
            if (currentStrategiesInStore.length === 0) dispatch(setStrategyState(initialStrategies));
        }
    }, [
        dispatch,
        initialTradeRecords,
        initialStrategies,
        currentTradesInStore,
        currentStrategiesInStore,
    ]);


    useEffect(() => {
        if (currentTradesInStore === null) return;
        // Rebuild derived totals from the canonical ledger after every mutation.
        dispatch(setInitialMonthViewSummary(getTradeSummary("day", currentTradesInStore)));
        dispatch(setInitialYearViewSummary(getTradeSummary("month", currentTradesInStore)));
        dispatch(setInitialTotalOfParticularYearSummary(getTradeSummary("year", currentTradesInStore)));
        dispatch(setTradeDetailsForEachDay(getTradeDetailsForEachDay(currentTradesInStore)));
    }, [currentTradesInStore, dispatch]);

    const mainNavItems = [
        { label: "Calendar", href: "/private/calendar", icon: CalendarIcon },
        { label: "History", href: "/private/history", icon: HistoryIcon },
        { label: "Strategies", href: "/private/strategies", icon: Target },
        { label: "Statistics", href: "/private/statistics", icon: BarChart2 },
        { label: "Daily Journal", href: "/private/journal", icon: BookOpen },
        { label: "Reports", href: "/private/tradeAI", icon: FileText },
    ];

    const ecosystemItems = [
        { label: "QuantBrew", href: "https://quantbrews.win/", icon: ExternalLink, external: true },
        { label: "Insights", href: "https://www.postsoma-2050.com/", icon: Lightbulb, external: true },
        { label: "GitHub", href: "https://github.com/postsoma-2050/VaultQuant", icon: Github, external: true },
    ];

    return (
        <>
            <Toaster position="top-right" richColors />
            <div className="vaultquant-workspace flex h-dvh min-h-0 bg-zinc-50 text-zinc-900 font-sans selection:bg-zinc-200 overflow-hidden">
                
                {/* PHYSICAL STEP 1: COLLAPSIBLE MINI-SIDEBAR */}
                <aside className={`${
                    isCollapsed ? "w-16 p-2.5" : "w-52 p-3"
                } h-dvh fixed left-0 top-0 bg-zinc-50 border-r border-zinc-200 flex flex-col z-40 shrink-0 select-none`}>
                    <div className="min-h-0 flex-1 overflow-y-auto space-y-6 pb-4">
                        {/* VaultQuant Brand Logo & Toggle Button */}
                        <div className={`flex items-center ${isCollapsed ? "justify-center flex-col gap-2" : "justify-between"} px-1 py-1`}>
                            <div className="flex items-center gap-3">
                                <div className="shrink-0 rounded-lg border border-zinc-200 bg-white p-1.5 text-zinc-800">
                                    <VaultQuantLogo className="h-5 w-5 text-zinc-900" />
                                </div>
                                {!isCollapsed && (
                                    <div>
                                        <span className="flex items-center gap-1.5 text-sm font-bold tracking-tight text-zinc-900">
                                            VaultQuant
                                        </span>
                                        <span className="text-xs text-zinc-500">
                                            Trading journal
                                        </span>
                                    </div>
                                )}
                            </div>

                            <button
                                type="button"
                                onClick={() => setIsCollapsed(!isCollapsed)}
                                title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                                aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                                aria-expanded={!isCollapsed}
                                className="shrink-0 rounded-lg p-1.5 text-zinc-500 transition-colors hover:bg-zinc-200/60 hover:text-zinc-900"
                            >
                                {isCollapsed ? <PanelLeftOpen className="h-4 w-4" aria-hidden="true" /> : <PanelLeftClose className="h-4 w-4" aria-hidden="true" />}
                            </button>
                        </div>

                        {/* Navigation Links Group */}
                        <div className="space-y-4">
                            <div>
                                {!isCollapsed && (
                                    <p className="mb-2 px-2 text-xs font-medium text-zinc-500">
                                        Main Navigation
                                    </p>
                                )}
                                <nav aria-label="Primary navigation" className="space-y-1">
                                    {mainNavItems.map((item) => {
                                        const Icon = item.icon;
                                        const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`) || (item.href === "/private/tradeAI" && pathname.startsWith("/private/reports-history"));
                                        return (
                                            <Link
                                                key={item.href}
                                                href={item.href}
                                                title={isCollapsed ? item.label : undefined}
                                                aria-label={item.label}
                                                aria-current={isActive ? "page" : undefined}
                                                className={`flex w-full items-center ${isCollapsed ? "justify-center px-0 py-2.5" : "justify-between px-3 py-2"} rounded-lg text-xs font-medium transition-colors ${
                                                    isActive
                                                        ? "border border-zinc-200 bg-white font-semibold text-zinc-900"
                                                        : "text-zinc-600 hover:bg-zinc-200/40 hover:text-zinc-900"
                                                }`}
                                            >
                                                <div className="flex items-center gap-2.5">
                                                    <Icon className={`h-4 w-4 shrink-0 ${isActive ? "text-zinc-900" : "text-zinc-500"}`} aria-hidden="true" />
                                                    {!isCollapsed && <span>{item.label}</span>}
                                                </div>
                                                {!isCollapsed && isActive && <div className="h-1.5 w-1.5 rounded-full bg-zinc-900" aria-hidden="true" />}
                                            </Link>
                                        );
                                    })}
                                    
                                    {/* Data Import & Backup Restore Button */}
                                    <button
                                        type="button"
                                        onClick={() => setIsImportModalOpen(true)}
                                        title={isCollapsed ? "Import & Backup" : undefined}
                                        aria-label="Import & Backup"
                                        className={`flex w-full cursor-pointer items-center ${isCollapsed ? "justify-center px-0 py-2.5" : "justify-between px-3 py-2"} rounded-lg text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-200/50 hover:text-zinc-900`}
                                    >
                                        <div className="flex items-center gap-2.5">
                                            <Upload className="h-4 w-4 shrink-0 text-zinc-500" aria-hidden="true" />
                                            {!isCollapsed && <span>Import & Backup</span>}
                                        </div>
                                    </button>
                                </nav>
                            </div>

                            <div>
                                {!isCollapsed && (
                                    <p className="mb-2 px-2 text-xs font-medium text-zinc-500">
                                        Ecosystem
                                    </p>
                                )}
                                <nav aria-label="External resources" className="space-y-1">
                                    {ecosystemItems.map((item) => {
                                        const Icon = item.icon;
                                        return (
                                            <a
                                                key={item.href}
                                                href={item.href}
                                                target="_blank"
                                                rel="noreferrer"
                                                title={isCollapsed ? item.label : undefined}
                                                aria-label={item.label}
                                                className={`flex w-full items-center ${isCollapsed ? "justify-center px-0 py-2.5" : "justify-between px-3 py-2"} rounded-lg text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-200/40 hover:text-zinc-900`}
                                            >
                                                <div className="flex items-center gap-2.5">
                                                    <Icon className="h-4 w-4 shrink-0 text-zinc-500" aria-hidden="true" />
                                                    {!isCollapsed && <span>{item.label}</span>}
                                                </div>
                                            </a>
                                        );
                                    })}
                                </nav>
                            </div>
                        </div>
                    </div>

                    {/* Sidebar Footer */}
                    <div className="shrink-0 border-t border-zinc-200 pt-3">
                        {!isCollapsed ? (
                            <div className="flex items-center justify-between px-2 text-xs text-zinc-600">
                                <span className="flex items-center gap-1.5 font-medium text-zinc-700">
                                    <span className="inline-block h-2 w-2 rounded-full bg-emerald-700" aria-hidden="true" /> Local workspace
                                </span>
                            </div>
                        ) : (
                            <div className="flex justify-center py-1" title="Local workspace" aria-label="Local workspace">
                                <span className="h-2 w-2 rounded-full bg-emerald-700" aria-hidden="true" />
                            </div>
                        )}
                    </div>
                </aside>

                {/* PHYSICAL STEP 2: FULL-BLEED RIGHT CANVAS (w-full max-w-none) */}
                <main id="workspace-content" className={`flex-1 min-w-0 min-h-0 h-full ${isCollapsed ? "ml-16" : "ml-52"} bg-zinc-50/50 overflow-auto`}>
                    {children}
                </main>
            </div>
            <ImportExportModal
                isOpen={isImportModalOpen}
                onClose={() => setIsImportModalOpen(false)}
            />
        </>
    );
}
