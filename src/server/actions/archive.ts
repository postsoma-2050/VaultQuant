"use server";
import { db } from "@/drizzle/db";
import * as schema from "@/drizzle/schema";
import { AIMemoryDigest, LiveChecklistItem, OpenPositionPayload, ReportsEntry, ReportType } from "@/types/tradeAI.types";
import { desc, eq } from "drizzle-orm";
import { ensureLocalUser } from "./user";
import { v4 as uuidv4 } from "uuid";

const { ReportsTable } = schema;

type ReportsSuccess = {
    success: true;
    reports: ReportsEntry[];
    reportId?: string;
};

type GetReportByIdSuccess = {
    success: true;
    report: ReportType;
};

type ReportError = {
    success: false;
    error: string;
};

type DeleteAddFavoriteReportSuccess = {
    success: true;
};

type ReportsResult = ReportsSuccess | ReportError;
type GetReportByIdResult = GetReportByIdSuccess | ReportError;
type DeleteAddFAvoriteReportResult =
    | DeleteAddFavoriteReportSuccess
    | ReportError;

export async function saveReport(report: ReportType, existingReportId?: string) {
    const userId = "local-user";
    await ensureLocalUser();

    try {
        if (existingReportId) {
            const existing = await db.query.ReportsTable.findFirst({ where: eq(ReportsTable.id, existingReportId) });
            if (!existing || existing.userId !== userId) return { success: false, error: "Report not found" };
            await db.update(ReportsTable).set({ reportData: report }).where(eq(ReportsTable.id, existingReportId));
            return { success: true, reportId: existingReportId };
        }
        const id = uuidv4();
        await db
            .insert(ReportsTable)
            .values({
                id,
                userId,
                reportData: report, // Store the complete report structure as JSON
            });

        return {
            success: true,
            reportId: id,
        };
    } catch (error) {
        console.error("Failed to save report:", error);
        if (error instanceof Error) {
            return { success: false, error: error.message };
        } else {
            return { success: false, error: "Unknown error occurred!" };
        }
    }
}

export async function getReports(): Promise<ReportsResult | null> {
    const userId = "local-user";
    await ensureLocalUser();

    try {
        const reports = await db
            .select()
            .from(ReportsTable)
            .where(eq(ReportsTable.userId, userId))
            .orderBy(desc(ReportsTable.createdAt));

        const reportEntries: ReportsEntry[] = reports.map((report) => {
            const data = report.reportData;
            const checklist: LiveChecklistItem[] = data?.liveExposureChecklist || [];
            const dangerCount = checklist.filter((item) => item.status === "danger").length;
            const warningCount = checklist.filter((item) => item.status === "warning").length;
            const safeCount = checklist.filter((item) => item.status === "safe").length;

            const hasPositionSnapshot = data?.portfolioSummary != null || Array.isArray(data?.openPositions);
            const openPositions = data?.openPositions || [];
            const symbols = Array.from(new Set(openPositions.map((p: OpenPositionPayload) => p.symbolName).filter(Boolean))) as string[];

            const priorityFlag = checklist.find((item) => item.status === "danger")
                ?? checklist.find((item) => item.status === "warning");
            let keyObservation = priorityFlag?.title || priorityFlag?.message || "";
            const mm = data?.moneyManagement || [];
            if (!keyObservation && mm.length > 0 && mm[0]?.content && mm[0].content.length > 0) {
                keyObservation = mm[0].content[0];
            } else if (!keyObservation) {
                const inst = data?.instruments || [];
                if (inst.length > 0 && inst[0]?.content && inst[0].content.length > 0) {
                    keyObservation = inst[0].content[0];
                }
            }

            return {
                reportId: report.id,
                // Keep the raw ISO timestamp for robust client formatting
                createdAt: report.createdAt,
                isFavorite: report.isFavorite,
                numberOfMessages:
                    [...(data?.instruments ?? []), ...(data?.moneyManagement ?? []), ...(data?.timeManagement ?? [])]
                        .reduce((count, message) => count + message.content.length, 0),
                hasPositionSnapshot,
                openPositionsCount: hasPositionSnapshot ? (data?.portfolioSummary?.totalOpenPositions ?? openPositions.length) : null,
                totalExposure: data?.portfolioSummary?.totalPositionValue ?? null,
                totalUnrealizedPnL: data?.portfolioSummary?.totalUnrealizedPnL ?? null,
                riskAssessed: checklist.length > 0,
                dangerCount,
                warningCount,
                safeCount,
                keyObservation,
                instruments: symbols,
            };
        });

        return {
            success: true,
            reports: reportEntries,
        };
    } catch (error) {
        console.error("Failed to fetch reports:", error);
        if (error instanceof Error) {
            return { success: false, error: error.message };
        }
        return { success: false, error: "Unknown error occurred!" };
    }
}

export async function getReportById(
    reportId: string | undefined
): Promise<GetReportByIdResult | null> {
    if (!reportId) return null;

    try {
        const report = await db.query.ReportsTable.findFirst({
            where: eq(ReportsTable.id, reportId),
        });

        if (!report) return { success: false, error: "Report not found" };

        return {
            success: true,
            report: report.reportData,
        };
    } catch (error) {
        console.error("Failed to fetch report by id:", error);
        if (error instanceof Error) {
            return { success: false, error: error.message };
        }
        return { success: false, error: "Unknown error occurred!" };
    }
}

export async function addRemoveFavorite(
    reportId: string | undefined
): Promise<DeleteAddFAvoriteReportResult | null> {
    if (!reportId) return null;

    try {
        const report = await db.query.ReportsTable.findFirst({
            where: eq(ReportsTable.id, reportId),
        });

        if (!report) return null;

        await db
            .update(ReportsTable)
            .set({
                isFavorite: !report.isFavorite,
            })
            .where(eq(ReportsTable.id, reportId));

        return {
            success: true,
        };
    } catch (error) {
        console.error("Failed to toggle favorite status:", error);
        if (error instanceof Error) {
            return { success: false, error: error.message };
        }
        return { success: false, error: "Unknown error occurred!" };
    }
}

export async function deleteReportFromDB(
    reportId: string | undefined
): Promise<DeleteAddFAvoriteReportResult | null> {
    if (!reportId) return null;

    try {
        await db.delete(ReportsTable).where(eq(ReportsTable.id, reportId));

        return {
            success: true,
        };
    } catch (error) {
        console.error("Failed to delete report:", error);
        if (error instanceof Error) {
            return { success: false, error: error.message };
        }
        return { success: false, error: "Unknown error occurred!" };
    }
}

function extractJournalPlainText(content: unknown, maxLen = 240): string {
    if (!content || typeof content !== "object") return "";
    const parts: string[] = [];
    const walk = (node: unknown) => {
        if (!node || typeof node !== "object") return;
        const n = node as { type?: string; text?: string; content?: unknown[] };
        if (n.type === "text" && typeof n.text === "string" && n.text.trim()) {
            parts.push(n.text.trim());
        }
        if (Array.isArray(n.content)) {
            for (const child of n.content) {
                walk(child);
                if (parts.join(" ").length >= maxLen) break;
            }
        }
    };
    walk(content);
    const combined = parts.join(" ").replace(/\s+/g, " ").trim();
    return combined.length > maxLen ? `${combined.slice(0, maxLen).trim()}…` : combined;
}

export async function getAIMemoryDigest(): Promise<AIMemoryDigest | null> {
    const userId = "local-user";
    await ensureLocalUser();

    try {
        const JournalTable = (schema as { JournalTable?: typeof schema.JournalTable }).JournalTable;
        const [recentReports, recentJournalRows] = await Promise.all([
            db
                .select({
                    createdAt: ReportsTable.createdAt,
                    reportData: ReportsTable.reportData,
                })
                .from(ReportsTable)
                .where(eq(ReportsTable.userId, userId))
                .orderBy(desc(ReportsTable.createdAt))
                .limit(2),
            JournalTable
                ? db
                      .select({
                          date: JournalTable.date,
                          content: JournalTable.content,
                      })
                      .from(JournalTable)
                      .where(eq(JournalTable.userId, userId))
                      .orderBy(desc(JournalTable.date))
                      .limit(5)
                : Promise.resolve([]),
        ]);

        const priorReports = recentReports.map((row) => {
            const checklist = row.reportData?.liveExposureChecklist ?? [];
            const riskFlags = checklist
                .filter((item) => item.status === "danger" || item.status === "warning")
                .map((item) => `${item.status.toUpperCase()}: ${item.title}`);
            const firstObservation =
                row.reportData?.timeManagement?.[0]?.content?.find((line) => !line.startsWith("## ")) ||
                row.reportData?.moneyManagement?.[0]?.content?.[0] ||
                "";
            return {
                createdAt: row.createdAt,
                riskFlags,
                keyObservation: firstObservation.slice(0, 220),
            };
        });

        const recentJournals = recentJournalRows
            .map((row) => ({
                date: row.date,
                summary: extractJournalPlainText(row.content, 240),
            }))
            .filter((entry) => entry.summary.length > 0);

        if (priorReports.length === 0 && recentJournals.length === 0) {
            return null;
        }

        return { priorReports, recentJournals };
    } catch (error) {
        console.error("Failed to build AI memory digest:", error);
        return null;
    }
}
