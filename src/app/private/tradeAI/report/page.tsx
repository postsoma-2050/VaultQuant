"use client";

import React, { useEffect, useState, useMemo, useRef } from "react";

import { getAIReport } from "@/features/ai/getAiReport";
import { useAppSelector } from "@/redux/store";
import {
    ApiResponse,
    AIMemoryDigest,
    ReportType,
    AIPayload,
} from "@/types/tradeAI.types";
import * as archiveActions from "@/server/actions/archive";
import { buildAIContext } from "@/features/ai/buildAIContext";
import { isActiveOpenTrade, normalizeSymbol } from "@/features/positions/aggregatePositions";
import ReportPage from "@/components/tradeAI/ReportPage";
import { useMarketPrices } from "@/hooks/useMarketPrices";
import CustomLoading from "@/components/CustomLoading";
import Link from "next/link";
import {
    AlertTriangle,
    ArrowLeft,
    CheckCircle2,
    FileText,
    RefreshCw,
} from "lucide-react";

type AiStatus = "idle" | "loading" | "ready" | "error";

function getErrorMessage(error: unknown): string {
    if (error instanceof Error && error.message.trim()) {
        return error.message;
    }
    return "The AI analysis could not be generated.";
}

export default function Report() {
    const trades = useAppSelector((state) => state.tradeRecords.listOfTrades);

    const strategies = useAppSelector((state) => state.strategies.strategies);
    const contextRef = useRef<AIPayload | null>(null);

    const [tokens, setTokens] = useState<number | undefined>();
    const [report, setReport] = useState<ReportType | null>(null);
    const [aiStatus, setAiStatus] = useState<AiStatus>("idle");
    const [aiError, setAiError] = useState<string | null>(null);
    const [requestKey, setRequestKey] = useState(0);
    const [memoryDigest, setMemoryDigest] = useState<AIMemoryDigest | null>(null);
    const [isMemoryReady, setIsMemoryReady] = useState(() => {
        const maybeFn = (archiveActions as { getAIMemoryDigest?: unknown }).getAIMemoryDigest;
        return typeof maybeFn !== "function";
    });

    useEffect(() => {
        document.title = "Performance Report · VaultQuant";
    }, []);

    useEffect(() => {
        const fn = (archiveActions as { getAIMemoryDigest?: () => Promise<AIMemoryDigest | null> }).getAIMemoryDigest;
        if (typeof fn !== "function") {
            setIsMemoryReady(true);
            return;
        }
        let active = true;
        fn()
            .then((digest) => {
                if (active) setMemoryDigest(digest);
            })
            .catch(() => {})
            .finally(() => {
                if (active) setIsMemoryReady(true);
            });
        return () => {
            active = false;
        };
    }, []);

    // 1. Fetch live market prices for active/open positions
    const openTrades = useMemo(() => {
        return (trades || []).filter(isActiveOpenTrade);
    }, [trades]);

    const symbols = useMemo(() => {
        return [...new Set(openTrades.map((t) => normalizeSymbol(t.symbolName)).filter(Boolean))];
    }, [openTrades]);

    const { prices, lastUpdated, error: pricesError, refetch: refetchPrices } = useMarketPrices(symbols);

    // If there are open trades, wait for the initial price load
    const isWaitingForPrices = symbols.length > 0 && !lastUpdated && !pricesError;
    const hasEnoughTrades = Boolean(trades && trades.length >= 3);

    const aiPayload = useMemo(
        () => buildAIContext(trades || [], prices, strategies, new Date().toISOString(), memoryDigest),
        [trades, prices, strategies, memoryDigest]
    );

    const fetchAiReport = async (payload: AIPayload, signal: AbortSignal) => {
        setAiStatus("loading");
        setAiError(null);

        try {
            const res = await fetch("/api/claude", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
                signal,
            });

            if (!res.ok) {
                const errorBody = await res.json().catch(() => null);
                throw new Error(
                    errorBody?.error ||
                        `AI analysis failed with status ${res.status}.`
                );
            }

            const claudeReport = (await res.json()) as ApiResponse;
            if (!claudeReport?.claudeComments) {
                throw new Error("The AI response was missing its analysis.");
            }

            if (signal.aborted) return;
            setReport((prev) => {
                if (!prev) return prev;
                const structuredLines: string[] = [];
                if (claudeReport.claudeComments.generalObservations.length > 0) {
                    structuredLines.push("## Key observations", ...claudeReport.claudeComments.generalObservations);
                }
                if (claudeReport.claudeComments.recommendations.length > 0) {
                    structuredLines.push("## Recommendations", ...claudeReport.claudeComments.recommendations);
                }
                return {
                    ...prev,
                    liveExposureChecklist: claudeReport.liveExposureChecklist,
                    timeManagement: [
                        {
                            type: "system",
                            content: structuredLines,
                        },
                        ...(prev.timeManagement?.slice(1) ?? []),
                    ],
                };
            });
            setAiStatus("ready");
        } catch (error) {
            if (signal.aborted) return;
            console.error("AI report API failed:", error);
            setAiError(getErrorMessage(error));
            setAiStatus("error");
        }
    };

    useEffect(() => {
        if (!hasEnoughTrades) return;
        const localReport = getAIReport(aiPayload.trades);

        if (isWaitingForPrices || !isMemoryReady) {
            setReport((previous) => {
                if (previous) return previous;
                return {
                    moneyManagement: [{ type: "system", content: localReport.moneyManagement }],
                    instruments: [{ type: "system", content: localReport.instruments }],
                    timeManagement: null,
                    portfolioSummary: aiPayload.portfolioSummary,
                    openPositions: aiPayload.openPositions,
                    aiContext: aiPayload,
                };
            });
            return;
        }

        const context = contextRef.current ?? aiPayload;
        contextRef.current = context;

        setReport((previous) => {
            if (!previous) {
                return {
                    moneyManagement: [{ type: "system", content: localReport.moneyManagement }],
                    instruments: [{ type: "system", content: localReport.instruments }],
                    timeManagement: null,
                    portfolioSummary: context.portfolioSummary,
                    openPositions: context.openPositions,
                    aiContext: context,
                };
            }
            if (previous.aiContext?.capturedAt !== context.capturedAt) {
                return {
                    ...previous,
                    portfolioSummary: context.portfolioSummary,
                    openPositions: context.openPositions,
                    aiContext: context,
                };
            }
            return previous;
        });

        const controller = new AbortController();
        void fetchAiReport(context, controller.signal);
        return () => controller.abort();
        // Quote refreshes after AI request starts must not replace the analysis snapshot or conversation.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hasEnoughTrades, isWaitingForPrices, isMemoryReady, requestKey]);

    if (!hasEnoughTrades) {
        return (
            <div className="flex min-h-full items-center justify-center bg-white p-6">
                <div className="w-full max-w-md text-center">
                    <AlertTriangle className="mx-auto h-7 w-7 text-amber-700" aria-hidden="true" />
                    <h1 className="mt-3 text-lg font-semibold text-zinc-900">
                        Not enough trades yet
                    </h1>
                    <p className="mt-1.5 text-sm leading-relaxed text-zinc-600">
                        A report needs at least 3 recorded trades. You currently have{" "}
                        {trades?.length ?? 0}.
                    </p>
                    <Link
                        href="/private/reports-history"
                        className="mt-5 inline-flex items-center gap-2 rounded-md border border-zinc-200 px-3 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-50"
                    >
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        Back to reports
                    </Link>
                </div>
            </div>
        );
    }

    if (!report) {
        return (
            <div className="flex min-h-full flex-col items-center justify-center gap-3 bg-white p-6">
                <CustomLoading />
                <p className="text-sm text-zinc-500">Preparing local analysis…</p>
            </div>
        );
    }

    return (
        <div className="flex h-full min-h-0 flex-col">
            <AiStatusBanner
                status={aiStatus}
                error={aiError}
                waitingForQuotes={isWaitingForPrices}
                pricesUnavailable={Boolean(report.portfolioSummary?.unpricedPositions)}
                onRetry={() => {
                    contextRef.current = null;
                    refetchPrices();
                    setRequestKey((key) => key + 1);
                }}
            />
            <div className="min-h-0 flex-1">
                <ReportPage
                    tokens={tokens}
                    goBackButton="Reports"
                    backHref="/private/reports-history"
                    report={report}
                    setReport={setReport}
                    setTokens={setTokens}
                    aiStatus={aiStatus}
                    aiError={aiError}
                />
            </div>
        </div>
    );
}

function AiStatusBanner({
    status,
    error,
    waitingForQuotes,
    pricesUnavailable,
    onRetry,
}: {
    status: AiStatus;
    error: string | null;
    waitingForQuotes: boolean;
    pricesUnavailable: boolean;
    onRetry: () => void;
}) {
    if (status === "ready") {
        return (
            <div className="flex items-center gap-2 border-b border-emerald-100 bg-emerald-50/60 px-4 py-2 text-xs text-emerald-800 md:px-8">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                AI analysis ready. Local rule analysis remains available offline.
                {pricesUnavailable && (
                    <span className="text-amber-700">
                        Some quotes were unavailable; portfolio value and unrealized P/L are unknown.
                    </span>
                )}
            </div>
        );
    }

    if (status === "error") {
        return (
            <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 border-b border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800 md:px-8"
            >
                <div className="flex min-w-0 items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="min-w-0">
                        AI analysis unavailable. Money management and instrument
                        reports were generated locally.
                        <span className="mt-0.5 block break-words text-rose-700/80">
                            {error}
                        </span>
                    </span>
                </div>
                <button
                    type="button"
                    onClick={onRetry}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-rose-200 bg-white px-2.5 py-1.5 font-medium text-rose-800 transition-colors hover:bg-rose-100"
                >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Retry AI analysis
                </button>
            </div>
        );
    }

    return (
        <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 bg-zinc-50 px-4 py-2.5 text-xs text-zinc-600 md:px-8"
        >
            <div className="flex items-start gap-2">
                {waitingForQuotes || status === "loading" ? (
                    <RefreshCw className="mt-0.5 h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                    <FileText className="mt-0.5 h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                    {waitingForQuotes
                        ? "Fetching live quotes for open positions before starting AI analysis. Local reports are ready below."
                        : status === "loading"
                        ? "Generating AI time-management analysis. Local reports are already available."
                        : "AI analysis is waiting to start."}
                </span>
            </div>
            {pricesUnavailable && (
                <span className="text-amber-700">
                    Some quotes were unavailable; portfolio value and unrealized P/L are unknown.
                </span>
            )}
        </div>
    );
}
