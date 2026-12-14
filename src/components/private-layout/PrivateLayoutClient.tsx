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
    Upload,
    Globe,
} from "lucide-react";
import { VaultQuantLogo } from "@/components/icons";
import { getTradeSummary } from "@/features/calendar/getTradeSummary";
import { getTradeDetailsForEachDay } from "@/features/calendar/getTradeDetailsForEachDay";
import ImportExportModal from "@/components/import-export/ImportExportModal";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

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

    useEffect(() => {
        if (typeof window === "undefined") return;
        const mediaQuery = window.matchMedia("(max-width: 1119px)");
        setIsCollapsed(mediaQuery.matches);

        const handleViewportChange = (event: MediaQueryListEvent) => {
            setIsCollapsed(event.matches);
        };
        mediaQuery.addEventListener("change", handleViewportChange);
        return () => mediaQuery.removeEventListener("change", handleViewportChange);
    }, []);

    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (!(event.metaKey || event.ctrlKey) || event.key !== "\\") return;
            const target = event.target as HTMLElement | null;
            if (
                target &&
                (target.tagName === "INPUT" ||
                    target.tagName === "TEXTAREA" ||
                    target.tagName === "SELECT" ||
                    target.isContentEditable)
            ) {
                return;
            }
            if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
            event.preventDefault();
            setIsCollapsed((prev) => !prev);
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, []);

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
        { label: "Reports", href: "/private/reports-history", icon: FileText },
    ];

    const ecosystemItems = [
        { label: "QuantBrew", href: "https://quantbrews.win/", icon: ExternalLink },
        { label: "Insights", href: "https://www.postsoma-2050.com/", icon: Lightbulb },
        { label: "GitHub", href: "https://github.com/postsoma-2050/VaultQuant", icon: Github },
    ];

    const utilityButtonClass = `flex w-full cursor-pointer items-center ${
        isCollapsed ? "justify-center px-0 py-2.5" : "gap-2.5 px-3 py-2"
    } rounded-lg text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-200/50 hover:text-zinc-900`;

    return (
        <>
            <Toaster position="top-right" richColors />
            <a
                href="#workspace-content"
                className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-zinc-900 focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-white focus:shadow-md"
            >
                Skip to main content
            </a>
            <div className="vaultquant-workspace flex h-dvh min-h-0 bg-zinc-50 text-zinc-900 font-sans selection:bg-zinc-200 overflow-hidden">
                
                {/* PHYSICAL STEP 1: COLLAPSIBLE MINI-SIDEBAR */}
                <aside className={`${
                    isCollapsed ? "w-16 p-2.5" : "w-52 p-3"
                } h-dvh fixed left-0 top-0 bg-zinc-50 border-r border-zinc-200 flex flex-col z-40 shrink-0 select-none`}>
                    <div className="min-h-0 flex-1 overflow-y-auto space-y-5 pb-4">
                        {/* VaultQuant Brand Logo & Toggle Button */}
                        <div className={`flex items-center ${isCollapsed ? "justify-center flex-col gap-2" : "justify-between"} px-1 py-1`}>
                            <div className="flex items-center gap-2.5">
                                <div className="shrink-0 rounded-lg border border-zinc-200 bg-white p-1.5 text-zinc-800">
                                    <VaultQuantLogo className="h-5 w-5 text-zinc-900" />
                                </div>
                                {!isCollapsed && (
                                    <span translate="no" className="text-sm font-bold tracking-tight text-zinc-900">
                                        VaultQuant
                                    </span>
                                )}
                            </div>

                            <button
                                type="button"
                                onClick={() => setIsCollapsed(!isCollapsed)}
                                title={isCollapsed ? "Expand sidebar (⌘\\)" : "Collapse sidebar (⌘\\)"}
                                aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                                aria-expanded={!isCollapsed}
                                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-500 transition-colors hover:bg-zinc-200/60 hover:text-zinc-900"
                            >
                                {isCollapsed ? <PanelLeftOpen className="h-4 w-4" aria-hidden="true" /> : <PanelLeftClose className="h-4 w-4" aria-hidden="true" />}
                            </button>
                        </div>

                        <nav aria-label="Primary navigation" className="space-y-1">
                            {mainNavItems.map((item) => {
                                const Icon = item.icon;
                                const isActive =
                                    pathname === item.href ||
                                    pathname.startsWith(`${item.href}/`) ||
                                    (item.href === "/private/reports-history" && pathname.startsWith("/private/tradeAI"));
                                return (
                                    <Link
                                        key={item.href}
                                        href={item.href}
                                        title={isCollapsed ? item.label : undefined}
                                        aria-label={item.label}
                                        aria-current={isActive ? "page" : undefined}
                                        className={`flex w-full items-center ${isCollapsed ? "justify-center px-0 py-2.5" : "gap-2.5 px-3 py-2"} rounded-lg text-xs font-medium transition-colors ${
                                            isActive
                                                ? "border border-zinc-200 bg-white font-semibold text-zinc-900"
                                                : "text-zinc-600 hover:bg-zinc-200/40 hover:text-zinc-900"
                                        }`}
                                    >
                                        <Icon className={`h-4 w-4 shrink-0 ${isActive ? "text-zinc-900" : "text-zinc-500"}`} aria-hidden="true" />
                                        {!isCollapsed && <span>{item.label}</span>}
                                    </Link>
                                );
                            })}
                        </nav>
                    </div>

                    <div className="shrink-0 space-y-1 border-t border-zinc-200/80 pt-3">
                        <button
                            type="button"
                            onClick={() => setIsImportModalOpen(true)}
                            title={isCollapsed ? "Import & Backup" : undefined}
                            aria-label="Import & Backup"
                            className={utilityButtonClass}
                        >
                            <Upload className="h-4 w-4 shrink-0 text-zinc-500" aria-hidden="true" />
                            {!isCollapsed && <span>Import &amp; Backup</span>}
                        </button>

                        <Popover>
                            <PopoverTrigger asChild>
                                <button
                                    type="button"
                                    title={isCollapsed ? "Resources" : undefined}
                                    aria-label="External resources"
                                    className={utilityButtonClass}
                                >
                                    <Globe className="h-4 w-4 shrink-0 text-zinc-500" aria-hidden="true" />
                                    {!isCollapsed && <span>Resources</span>}
                                </button>
                            </PopoverTrigger>
                            <PopoverContent side="right" align="end" className="w-44 p-1.5 bg-white border border-zinc-200 rounded-lg shadow-md">
                                <nav aria-label="External resources" className="flex flex-col gap-0.5">
                                    {ecosystemItems.map((item) => {
                                        const Icon = item.icon;
                                        return (
                                            <a
                                                key={item.href}
                                                href={item.href}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
                                            >
                                                <Icon className="h-3.5 w-3.5 shrink-0 text-zinc-500" aria-hidden="true" />
                                                <span>{item.label}</span>
                                            </a>
                                        );
                                    })}
                                </nav>
                            </PopoverContent>
                        </Popover>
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
