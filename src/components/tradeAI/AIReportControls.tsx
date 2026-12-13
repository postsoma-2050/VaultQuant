"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { FileText, FolderOpen, ShieldCheck, ArrowRight, Activity, Clock, BarChart3, AlertTriangle } from "lucide-react";
import { useAppSelector } from "@/redux/store";

export default function AIReportControls() {
    const router = useRouter();
    const trades = useAppSelector((state) => state.tradeRecords.listOfTrades);
    const [loading, setLoading] = useState(false);
    const isLoadingTrades = trades === null;
    const tradeCount = trades?.length ?? 0;
    const canGenerate = !isLoadingTrades && tradeCount >= 3;

    const handleNavigate = async () => {
        if (loading || isLoadingTrades) return;
        setLoading(true);

        if (!canGenerate) {
            toast.error(
                "You need at least 3 trades to generate a report. Keep trading and try again!"
            );
            setLoading(false);
            return;
        }

        router.push("/private/tradeAI/report");
    };

    return (
        <div className="min-h-full w-full space-y-5 bg-zinc-50 p-4 text-zinc-900 md:p-6">
            <div className="w-full rounded-lg border border-zinc-200 bg-white p-5 md:p-6">
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div className="space-y-1.5">
                        <div className="flex items-center gap-2.5">
                            <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-2 text-zinc-700">
                                <FileText size={18} aria-hidden="true" />
                            </div>
                            <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">
                                Trading Reports
                            </h1>
                        </div>
                        <p className="max-w-xl text-sm leading-relaxed text-zinc-600">
                            Review money management, instrument performance, and timing patterns from your recorded trades.
                        </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2 self-start rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium tabular-nums text-zinc-700 sm:self-auto">
                        <Activity size={14} className="text-zinc-500" aria-hidden="true" />
                        <span>
                            {isLoadingTrades
                                ? "Loading trades..."
                                : `${tradeCount} ${tradeCount === 1 ? "trade" : "trades"} recorded`}
                        </span>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
                <div className="flex flex-col justify-between gap-5 rounded-lg border border-zinc-200 bg-white p-5 md:col-span-7 md:p-6">
                    <div className="space-y-3">
                        <div className="flex items-center justify-between">
                            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-800">
                                <FileText size={18} aria-hidden="true" />
                            </div>
                            <span className="text-xs font-medium text-zinc-500">
                                Rule analysis + AI review
                            </span>
                        </div>

                        <div>
                            <h2 className="text-base font-semibold tracking-tight text-zinc-900">
                                Generate Performance Report
                            </h2>
                            <p className="mt-1 text-sm leading-relaxed text-zinc-600">
                                Evaluate position sizing rules, winning and losing instruments, and 3-hour time windows.
                            </p>
                        </div>

                        <div className="grid grid-cols-1 gap-2 border-t border-zinc-100 pt-3 text-xs text-zinc-700 sm:grid-cols-3">
                            <div className="flex items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 p-2">
                                <ShieldCheck size={14} className="shrink-0 text-emerald-700" aria-hidden="true" />
                                <span className="truncate">Money Management</span>
                            </div>
                            <div className="flex items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 p-2">
                                <BarChart3 size={14} className="shrink-0 text-blue-700" aria-hidden="true" />
                                <span className="truncate">Win-Rate by Asset</span>
                            </div>
                            <div className="flex items-center gap-1.5 rounded-md border border-zinc-200 bg-zinc-50 p-2">
                                <Clock size={14} className="shrink-0 text-amber-700" aria-hidden="true" />
                                <span className="truncate">3-Hour Windows</span>
                            </div>
                        </div>
                    </div>

                    <div className="space-y-2.5">
                        <button
                            type="button"
                            onClick={handleNavigate}
                            disabled={loading || isLoadingTrades || !canGenerate}
                            className="flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-zinc-800 disabled:cursor-not-allowed disabled:bg-zinc-300 disabled:text-zinc-600"
                        >
                            {isLoadingTrades || canGenerate ? (
                                <FileText size={15} aria-hidden="true" />
                            ) : (
                                <AlertTriangle size={15} aria-hidden="true" />
                            )}
                            <span>
                                {isLoadingTrades
                                    ? "Loading trade history..."
                                    : loading
                                    ? "Opening report..."
                                    : canGenerate
                                    ? "Generate report"
                                    : `3 trades required (${tradeCount}/3)`}
                            </span>
                            {canGenerate && <ArrowRight size={15} aria-hidden="true" />}
                        </button>
                        {!isLoadingTrades && !canGenerate && (
                            <div className="flex items-center justify-between gap-2 rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-600">
                                <span>
                                    Record {3 - tradeCount} more {3 - tradeCount === 1 ? "trade" : "trades"} to unlock reports.
                                </span>
                                <Link
                                    href="/private/calendar"
                                    className="shrink-0 font-medium text-zinc-900 underline underline-offset-2 hover:text-zinc-700"
                                >
                                    Add trades in Calendar
                                </Link>
                            </div>
                        )}
                    </div>
                </div>

                <div className="flex flex-col justify-between gap-5 rounded-lg border border-zinc-200 bg-white p-5 md:col-span-5 md:p-6">
                    <div className="space-y-3">
                        <div className="flex items-center justify-between">
                            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-700">
                                <FolderOpen size={18} aria-hidden="true" />
                            </div>
                            <span className="text-xs font-medium text-zinc-500">
                                Saved locally
                            </span>
                        </div>

                        <div>
                            <h2 className="text-base font-semibold tracking-tight text-zinc-900">
                                Past Reports Archive
                            </h2>
                            <p className="mt-1 text-sm leading-relaxed text-zinc-600">
                                Revisit saved performance reports, risk snapshots, and follow-up Q&amp;A threads.
                            </p>
                        </div>

                        <div className="space-y-2 border-t border-zinc-100 pt-3 text-xs text-zinc-700">
                            <div className="flex items-center justify-between rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2">
                                <span>Includes</span>
                                <span className="font-medium text-zinc-900">Rules &amp; follow-up notes</span>
                            </div>
                            <div className="flex items-center justify-between rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2">
                                <span>Exposure snapshot</span>
                                <span className="font-medium text-zinc-900">Open lots &amp; P/L</span>
                            </div>
                        </div>
                    </div>

                    <Link
                        href="/private/reports-history"
                        className="flex w-full items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-white px-5 py-2.5 text-sm font-medium text-zinc-800 transition-colors hover:bg-zinc-50"
                    >
                        <FolderOpen size={15} aria-hidden="true" />
                        <span>View Archive</span>
                        <ArrowRight size={15} aria-hidden="true" />
                    </Link>
                </div>
            </div>
        </div>
    );
}
