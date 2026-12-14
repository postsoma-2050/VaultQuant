"use client";

import React, { useEffect, useRef, useState } from "react";
import {
    Select,
    SelectContent,
    SelectGroup,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { CustomButton } from "../CustomButton";
import GeneratedReport from "./GeneratedReport";
import { Category, ReportType, OpenPositionPayload, PortfolioRiskSummary } from "@/types/tradeAI.types";
import { saveReport } from "@/server/actions/archive";
import { toast } from "sonner";
import LiveExposureChecklist from "./LiveExposureChecklist";

interface ReportPageProps {
    goBackButton: string;
    backHref?: string;
    reportId?: string;
    tokens?: number | undefined;
    report: ReportType | null;
    setReport: React.Dispatch<React.SetStateAction<ReportType | null>>;
    setTokens?: React.Dispatch<React.SetStateAction<number | undefined>>;
    openPositions?: OpenPositionPayload[] | null;
    portfolioSummary?: PortfolioRiskSummary | null;
    aiStatus?: "idle" | "loading" | "ready" | "error";
    aiError?: string | null;
}

export default function ReportPage({
    goBackButton,
    backHref = "/private/reports-history",
    reportId,
    report,
    setReport,
    setTokens,
    openPositions,
    portfolioSummary,
    aiStatus,
    aiError,
}: ReportPageProps) {
    const [selectCategory, setSelectCategory] =
        useState<Category>("moneyManagement");
    const [isSaving, setIsSaving] = useState(false);
    const [savedId, setSavedId] = useState(reportId);
    const [savedSnapshot, setSavedSnapshot] = useState<string | null>(reportId && report ? JSON.stringify(report) : null);
    const [showLeavePrompt, setShowLeavePrompt] = useState(false);
    const saving = useRef(false);
    const allowLeaveRef = useRef(false);
    const backLinkRef = useRef<HTMLAnchorElement>(null);
    const hasSaved = savedSnapshot !== null && savedSnapshot === JSON.stringify(report);
    const hasFollowUpMessages = Boolean(
        report &&
            (["moneyManagement", "instruments", "timeManagement"] as Category[]).some((cat) =>
                (report[cat] ?? []).some((msg) => msg.type === "user")
            )
    );
    const hasUnsavedFollowUp = hasFollowUpMessages && !hasSaved;

    useEffect(() => {
        if (!hasUnsavedFollowUp) {
            setShowLeavePrompt(false);
            return;
        }
        const handleBeforeUnload = (e: BeforeUnloadEvent) => {
            e.preventDefault();
            e.returnValue = "";
        };
        window.addEventListener("beforeunload", handleBeforeUnload);
        return () => window.removeEventListener("beforeunload", handleBeforeUnload);
    }, [hasUnsavedFollowUp]);

    const handleSaveReport = async (): Promise<boolean> => {
        if (!report || saving.current || hasSaved) return hasSaved;
        saving.current = true;
        setIsSaving(true);
        try {
            const snapshot = JSON.stringify(report);
            const response = await saveReport(report, savedId);
            if (response && response.success) {
                setSavedId(response.reportId);
                setSavedSnapshot(snapshot);
                toast.success("The report has been saved successfully!");
                return true;
            } else {
                toast.error("Failed to save report. Please try again.");
                return false;
            }
        } catch {
            toast.error("An error occurred while saving the report.");
            return false;
        } finally {
            saving.current = false;
            setIsSaving(false);
        }
    };

    // Connect data pipeline: read from props or from report object (for archived reports)
    const checklist = report?.liveExposureChecklist;
    const summary = portfolioSummary ?? report?.portfolioSummary ?? null;
    const positions = openPositions ?? report?.openPositions ?? null;

    if (report) {
        return (
            <div className="flex h-full min-h-0 min-w-0 flex-col">
                <div className="relative flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 bg-white px-4 py-3 md:px-8">
                    <div className="flex min-w-0 items-center gap-3">
                        <Link
                            ref={backLinkRef}
                            href={backHref}
                            onClick={(e) => {
                                if (allowLeaveRef.current) {
                                    allowLeaveRef.current = false;
                                    return;
                                }
                                if (hasUnsavedFollowUp) {
                                    e.preventDefault();
                                    setShowLeavePrompt(true);
                                }
                            }}
                            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 px-2.5 py-1.5 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-50 hover:text-zinc-900">
                            <ArrowLeft size={16} aria-hidden="true" />
                            <span>{goBackButton}</span>
                        </Link>
                        <h1 className="truncate text-2xl font-semibold tracking-tight text-zinc-900">
                            Performance Report
                        </h1>
                    </div>

                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <Select
                            value={selectCategory}
                            onValueChange={(value: Category) =>
                                setSelectCategory(value)
                            }>
                            <SelectTrigger
                                aria-label="Report category"
                                className="h-9 w-[185px] rounded-md border-zinc-200 font-medium text-zinc-700 hover:bg-zinc-50">
                                <SelectValue placeholder="Choose category" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectGroup>
                                    <SelectItem value="moneyManagement">
                                        Money management
                                    </SelectItem>
                                    <SelectItem value="instruments">
                                        Instruments
                                    </SelectItem>
                                    <SelectItem value="timeManagement">
                                        Time management
                                    </SelectItem>
                                </SelectGroup>
                            </SelectContent>
                        </Select>
                        <CustomButton
                            onClick={handleSaveReport}
                            disabled={isSaving || hasSaved}
                            className="h-9"
                            isBlack={false}>
                            {isSaving ? "Saving…" : hasSaved ? "Saved" : savedId ? "Save changes" : "Save report"}
                        </CustomButton>
                    </div>
                </div>

                {showLeavePrompt && (
                    <div
                        role="alert"
                        className="mx-4 mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/90 px-3 py-2 text-xs md:mx-8"
                    >
                        <span className="font-medium text-amber-950">
                            You have unsaved follow-up notes. Save this report before leaving?
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                            <button
                                type="button"
                                onClick={() => setShowLeavePrompt(false)}
                                className="rounded-md px-2.5 py-1 font-medium text-zinc-700 hover:bg-white/80 transition-colors"
                            >
                                Stay
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    allowLeaveRef.current = true;
                                    setShowLeavePrompt(false);
                                    backLinkRef.current?.click();
                                }}
                                className="rounded-md px-2.5 py-1 font-medium text-rose-700 hover:bg-white/80 transition-colors"
                            >
                                Leave without saving
                            </button>
                            <button
                                type="button"
                                disabled={isSaving}
                                onClick={async () => {
                                    const ok = await handleSaveReport();
                                    if (ok) {
                                        allowLeaveRef.current = true;
                                        setShowLeavePrompt(false);
                                        backLinkRef.current?.click();
                                    }
                                }}
                                className="rounded-md bg-zinc-900 px-2.5 py-1 font-medium text-white hover:bg-zinc-800 transition-colors disabled:opacity-50"
                            >
                                {isSaving ? "Saving…" : "Save & leave"}
                            </button>
                        </div>
                    </div>
                )}

                {/* Real-time Open Positions Risk & Safety Checklist */}
                <LiveExposureChecklist
                    checklist={checklist}
                    portfolioSummary={summary}
                    openPositions={positions}
                />

                <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                    <GeneratedReport
                        report={report}
                        setReport={setReport}
                        setTokens={setTokens}
                        selectCategory={selectCategory}
                        aiStatus={aiStatus}
                        aiError={aiError}
                    />
                </div>
            </div>
        );
    } else {
        return (
            <div className="flex min-h-full items-center justify-center p-6">
                <p className="text-sm text-zinc-500">No report is available.</p>
            </div>
        );
    }
}
