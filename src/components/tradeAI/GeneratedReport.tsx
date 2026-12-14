"use client";

import React, { Dispatch, SetStateAction, useState, useRef, useEffect, useMemo } from "react";
import { ReportCard } from "./ReportCard";
import { ArrowUp, Loader2, Square } from "lucide-react";

import { AIConversationMessage, Category, ReportType } from "@/types/tradeAI.types";
import { toast } from "sonner";
import AutoResizeTextarea from "@/features/archive/AutoResizeTextarea";
import { getReportContext } from "@/features/ai/buildAIContext";

type GeneratedReportType = {
    report: ReportType | null;
    selectCategory: Category;
    setReport: Dispatch<SetStateAction<ReportType | null>>;
    setTokens?: Dispatch<SetStateAction<number | undefined>>;
    aiStatus?: "idle" | "loading" | "ready" | "error";
    aiError?: string | null;
};

const ALL_CATEGORIES: Category[] = ["moneyManagement", "instruments", "timeManagement"];

const CATEGORY_STARTER_PROMPTS: Record<Category, string[]> = {
    moneyManagement: [
        "Which current open position carries the biggest unrealized loss?",
        "How should I adjust my risk-reward ratio based on my win rate?",
        "Compare my long vs short realized expectancy",
    ],
    instruments: [
        "Why did my worst losing symbols lose money?",
        "Review my active holdings and concentration risk",
        "Which assets gave me the cleanest risk-adjusted edge?",
    ],
    timeManagement: [
        "Which 3-hour window shows my best execution edge?",
        "Where am I breaking my strategy checklist most?",
        "Connect my recent journal notes to my weak sessions",
    ],
};

function buildCrossCategorySummary(report: ReportType, activeCategory: Category): string | undefined {
    const sections: string[] = [];
    for (const cat of ALL_CATEGORIES) {
        if (cat === activeCategory) continue;
        const items = report[cat];
        if (!items || items.length === 0) continue;
        const snippet = items
            .map((entry) => `${entry.roleLabel ?? (entry.type === "user" ? "Trader" : "Analysis")}: ${entry.content.join(" ")}`)
            .map((line) => (line.length > 350 ? `${line.slice(0, 350)}…` : line))
            .join(" | ");
        if (snippet) {
            sections.push(`[${cat}] ${snippet}`);
        }
    }
    return sections.length > 0 ? sections.join("\n") : undefined;
}

declare module "@/types/tradeAI.types" {
    interface dialogWindowType {
        roleLabel?: string;
    }
}

export default function GeneratedReport({
    report,
    selectCategory,
    setReport,
    aiStatus,
    aiError,
}: GeneratedReportType) {
    const [followUpQuestionInput, setFollowUpQuestionInput] = useState("");
    const [followUpErrors, setFollowUpErrors] = useState<
        Partial<Record<Category, string | null>>
    >({});
    const [pendingQuestions, setPendingQuestions] = useState<
        Partial<Record<Category, string>>
    >({});

    const pendingCategories = useRef(new Set<Category>());
    const abortControllersRef = useRef<Partial<Record<Category, AbortController>>>({});
    const scrollContainerRef = useRef<HTMLDivElement>(null);

    const [loading, setLoading] = useState({
        moneyManagement: false,
        instruments: false,
        timeManagement: false,
    });

    // Reset scroll position to top when switching report categories
    useEffect(() => {
        if (scrollContainerRef.current) {
            scrollContainerRef.current.scrollTop = 0;
        }
    }, [selectCategory]);

    // Abort in-flight follow-up requests if component unmounts
    useEffect(() => {
        const controllers = abortControllersRef.current;
        return () => {
            Object.values(controllers).forEach((ctrl) => ctrl?.abort());
        };
    }, []);

    const starterPrompts = useMemo(() => {
        const hasOpenPositions = Boolean(
            (report?.openPositions && report.openPositions.length > 0) ||
            (report?.portfolioSummary && report.portfolioSummary.totalOpenPositions > 0)
        );
        const prompts = [...CATEGORY_STARTER_PROMPTS[selectCategory]];
        if (selectCategory === "moneyManagement" && !hasOpenPositions) {
            prompts[0] = "Calculate the minimum R:R ratio I need to stay profitable";
        }
        return prompts;
    }, [selectCategory, report?.openPositions, report?.portfolioSummary]);

    const handleCancelFollowUp = (category: Category) => {
        abortControllersRef.current[category]?.abort();
    };

    const handleFollowUpQuestionSubmit = async (
        e: React.FormEvent<HTMLFormElement> | React.KeyboardEvent<HTMLTextAreaElement>
    ) => {
        e.preventDefault();

        if (followUpQuestionInput.trim() === "") {
            return;
        }

        const tempQuestionStorage = followUpQuestionInput.trim();
        const categoryBeforeRequest = selectCategory;
        const previousCategoryReport = report?.[categoryBeforeRequest];
        if (!report || !previousCategoryReport || pendingCategories.current.has(categoryBeforeRequest)) return;
        pendingCategories.current.add(categoryBeforeRequest);

        const controller = new AbortController();
        abortControllersRef.current[categoryBeforeRequest] = controller;

        setFollowUpQuestionInput("");
        setFollowUpErrors((prev) => ({
            ...prev,
            [categoryBeforeRequest]: null,
        }));
        setPendingQuestions((prev) => ({
            ...prev,
            [categoryBeforeRequest]: tempQuestionStorage,
        }));

        try {
            setLoading((prevLoading) => ({
                ...prevLoading,
                [categoryBeforeRequest]: true,
            }));

            const conversationHistory: AIConversationMessage[] = previousCategoryReport
                .map((entry) => ({
                    role: (entry.type === "user" ? "user" : "assistant") as "user" | "assistant",
                    content: entry.content.join("\n"),
                }))
                .filter((turn) => turn.content.trim() !== "")
                .slice(-12);

            const crossCategorySummary = buildCrossCategorySummary(report, categoryBeforeRequest);

            const res = await fetch("/api/follow-up-claude", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                signal: controller.signal,
                body: JSON.stringify({
                    ...getReportContext(report),
                    category: categoryBeforeRequest,
                    followUpQuestion: tempQuestionStorage,
                    prevResponse: JSON.stringify(previousCategoryReport),
                    conversationHistory,
                    ...(crossCategorySummary ? { crossCategorySummary } : {}),
                }),
            });

            if (!res.ok) {
                const errorMessage = await res.json().catch(() => null);
                throw new Error(
                    errorMessage?.error ||
                        "The AI follow-up request failed. Try again."
                );
            }

            const data = await res.json();

            const claudeReport = JSON.parse(data.content[0].text);
            if (!Array.isArray(claudeReport.answer) || !claudeReport.answer.every((item: unknown) => typeof item === "string")) {
                throw new Error("The AI returned an unexpected response format.");
            }

            setReport((prevReport) => {
                const currentCategory = prevReport?.[categoryBeforeRequest];
                if (!prevReport || !currentCategory) return prevReport;

                return {
                    ...prevReport,
                    [categoryBeforeRequest]: [
                        ...currentCategory,
                        { type: "user", content: [tempQuestionStorage] },
                        { type: "system", content: claudeReport.answer },
                    ],
                };
            });
        } catch (error) {
            if (error instanceof DOMException && error.name === "AbortError") {
                setFollowUpQuestionInput((prev) => prev || tempQuestionStorage);
                return;
            }
            console.error(error);
            const message =
                error instanceof Error
                    ? error.message
                    : "The AI follow-up request failed. Try again.";
            setFollowUpErrors((prev) => ({
                ...prev,
                [categoryBeforeRequest]: message,
            }));
            toast.error(message);
        } finally {
            delete abortControllersRef.current[categoryBeforeRequest];
            pendingCategories.current.delete(categoryBeforeRequest);
            setPendingQuestions((prev) => {
                const next = { ...prev };
                delete next[categoryBeforeRequest];
                return next;
            });
            setLoading((prevLoading) => ({
                ...prevLoading,
                [categoryBeforeRequest]: false,
            }));
        }
    };

    const activeFollowUpError = followUpErrors[selectCategory] ?? null;
    const activePendingQuestion = pendingQuestions[selectCategory] ?? null;
    const isActiveLoading = loading[selectCategory];

    return (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <div ref={scrollContainerRef} className="min-h-0 min-w-0 flex-1 overflow-y-auto px-4 pb-6 pt-2 md:px-8">
                {report && report[selectCategory] ? (
                    <ReportCard
                        items={report[selectCategory]}
                        loading={isActiveLoading}
                        pendingQuestion={activePendingQuestion}
                        categoryKey={selectCategory}
                    />
                ) : (
                    <div className="flex min-h-48 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-zinc-200 px-6 text-center text-sm text-zinc-600">
                        {!report ? (
                            <p>Select a category to view the report.</p>
                        ) : selectCategory === "timeManagement" &&
                          (aiStatus === "loading" || aiStatus === "idle") ? (
                            <>
                                <Loader2 className="h-5 w-5 animate-spin text-zinc-500" aria-hidden="true" />
                                <p>Generating AI time-management analysis…</p>
                            </>
                        ) : selectCategory === "timeManagement" &&
                          aiStatus === "error" ? (
                            <>
                                <p className="font-medium text-rose-700">
                                    AI time-management analysis could not be loaded.
                                </p>
                                {aiError && (
                                    <p className="max-w-md text-xs text-zinc-500">
                                        {aiError}
                                    </p>
                                )}
                            </>
                        ) : (
                            <p>This section is not available in the saved report.</p>
                        )}
                    </div>
                )}
            </div>

            {report && (
            <div className="shrink-0 border-t border-zinc-200 bg-white px-4 py-3 md:px-8">
                {activeFollowUpError && (
                    <p
                        role="alert"
                        className="mx-auto mb-2 max-w-4xl text-xs text-rose-700"
                    >
                        {activeFollowUpError}
                    </p>
                )}
                {!isActiveLoading && report[selectCategory] && (
                    <div className="mx-auto mb-2 flex max-w-4xl flex-wrap items-center gap-1.5">
                        <span className="text-xs text-zinc-500 mr-1">Try asking:</span>
                        {starterPrompts.map((prompt) => (
                            <button
                                key={prompt}
                                type="button"
                                onClick={() => setFollowUpQuestionInput(prompt)}
                                className="rounded-md border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs text-zinc-700 transition-colors hover:bg-zinc-100 hover:text-zinc-900"
                            >
                                {prompt}
                            </button>
                        ))}
                    </div>
                )}
                <form
                    onSubmit={handleFollowUpQuestionSubmit}
                    className="relative mx-auto flex max-w-4xl items-center">
                    <AutoResizeTextarea
                        aria-label="Ask a follow-up question"
                        value={followUpQuestionInput}
                        onChange={(e) => setFollowUpQuestionInput(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                if (!isActiveLoading && followUpQuestionInput.trim() !== "") {
                                    handleFollowUpQuestionSubmit(e);
                                }
                            }
                        }}
                        placeholder="Ask a follow-up question in any language…"
                        className="max-h-32 w-full resize-none rounded-lg border border-zinc-200 bg-zinc-50 py-2.5 pl-3 pr-12 text-sm text-zinc-800 transition-colors placeholder:text-zinc-500 focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400"
                    />

                    {isActiveLoading ? (
                        <button
                            type="button"
                            aria-label="Stop generating response"
                            title="Stop"
                            onClick={() => handleCancelFollowUp(selectCategory)}
                            className="absolute right-2 inline-flex h-8 w-8 items-center justify-center rounded-md bg-rose-600 text-white transition-colors hover:bg-rose-700"
                        >
                            <Square size={12} className="fill-current" aria-hidden="true" />
                        </button>
                    ) : (
                        <button
                            type="submit"
                            aria-label="Send follow-up question"
                            disabled={!report[selectCategory] || followUpQuestionInput.trim() === ""}
                            className="absolute right-2 inline-flex h-8 w-8 items-center justify-center rounded-md bg-zinc-900 text-white transition-colors hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            <ArrowUp size={16} aria-hidden="true" />
                        </button>
                    )}
                </form>
                <p className="mx-auto mt-1.5 max-w-4xl text-xs text-zinc-500">
                    AI insights are for trade review only — verify figures against your ledger.
                </p>
            </div>
            )}
        </div>
    );
}
