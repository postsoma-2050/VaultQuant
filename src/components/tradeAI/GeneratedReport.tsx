"use client";

import React, { Dispatch, SetStateAction, useState, useRef } from "react";
import { ReportCard } from "./ReportCard";
import { ArrowUp, Loader2 } from "lucide-react";

import { Category, ReportType } from "@/types/tradeAI.types";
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

    const [loading, setLoading] = useState({
        moneyManagement: false,
        instruments: false,
        timeManagement: false,
    });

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

            const res = await fetch("/api/follow-up-claude", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    ...getReportContext(report),
                    category: categoryBeforeRequest,
                    followUpQuestion: tempQuestionStorage,
                    prevResponse: JSON.stringify(previousCategoryReport),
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

    return (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <div className="min-h-0 min-w-0 flex-1 overflow-y-auto px-4 pb-6 pt-2 md:px-8">
                {report && report[selectCategory] ? (
                    <ReportCard
                        items={report[selectCategory]}
                        loading={loading[selectCategory]}
                        pendingQuestion={activePendingQuestion}
                    />
                ) : (
                    <div className="flex min-h-48 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-zinc-200 px-6 text-center text-sm text-zinc-600">
                        {!report ? (
                            <p>Select a category to view the report.</p>
                        ) : selectCategory === "timeManagement" &&
                          (aiStatus === "loading" || aiStatus === "idle") ? (
                            <>
                                <Loader2 className="h-5 w-5 animate-spin text-zinc-500" />
                                <p>Generating AI time-management analysis...</p>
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
                                if (!loading[selectCategory] && followUpQuestionInput.trim() !== "") {
                                    handleFollowUpQuestionSubmit(e);
                                }
                            }
                        }}
                        placeholder="Ask a follow-up question..."
                        className="max-h-32 w-full resize-none rounded-lg border border-zinc-200 bg-zinc-50 py-2.5 pl-3 pr-12 text-sm text-zinc-800 transition-colors placeholder:text-zinc-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-zinc-400"
                    />

                    <button
                        type="submit"
                        aria-label="Send follow-up question"
                        disabled={
                            loading[selectCategory] || !report[selectCategory] ||
                            followUpQuestionInput.trim() === ""
                        }
                        className="absolute right-2 rounded-md bg-zinc-900 p-2 text-white transition-colors hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-40">
                        {loading[selectCategory] ? (
                            <Loader2 size={16} className="animate-spin" />
                        ) : (
                            <ArrowUp size={16} />
                        )}
                    </button>
                </form>
            </div>
            )}
        </div>
    );
}
