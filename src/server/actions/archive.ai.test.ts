import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";
import path from "node:path";
import { build } from "esbuild";
import { buildAIContext } from "@/features/ai/buildAIContext";
import type { ReportType } from "@/types/tradeAI.types";

test("real archive actions roundtrip new and original report shapes using an in-memory DB double", async () => {
    const bundle = await build({
        entryPoints: [path.resolve("src/server/actions/archive.ts")], bundle: true,
        platform: "node", format: "cjs", packages: "external", write: false,
        plugins: [{ name: "memory-only-archive", setup(builder) {
            const mocks: Record<string, string> = {
                "@/drizzle/db": `export const db = globalThis.__archiveOffline.db;`,
                "@/drizzle/schema": 'export const ReportsTable = { id: "id", userId: "userId", createdAt: "createdAt" };',
                "./user": 'export async function ensureLocalUser() { globalThis.__archiveOffline.ensured++; }',
                "drizzle-orm": 'export const eq = (column, value) => ({ column, value }); export const desc = column => column;',
                uuid: 'export const v4 = () => "new-report";',
            };
            builder.onResolve({ filter: /^(?:@\/drizzle\/|\.\/user$|drizzle-orm$|uuid$|@libsql)/ }, args => {
                if (!(args.path in mocks)) throw new Error("Database access forbidden: " + args.path);
                return { path: args.path, namespace: "memory" };
            });
            builder.onLoad({ filter: /.*/, namespace: "memory" }, args => ({ contents: mocks[args.path] }));
        } }],
    });
    type Row = { id: string; userId: string; createdAt: string; isFavorite: boolean; reportData: ReportType };
    const rows = new Map<string, Row>();
    type Condition = { column: keyof Row; value: string };
    const matching = (condition: Condition) => [...rows.values()].filter(row => row[condition.column] === condition.value);
    const state = { ensured: 0, db: {
        query: { ReportsTable: { findFirst: async ({ where }: { where: Condition }) => structuredClone(matching(where)[0]) } },
        insert: () => ({ values: async (row: Omit<Row, "createdAt" | "isFavorite">) => rows.set(row.id, structuredClone({ ...row, createdAt: "2026-01-04T12:00:00Z", isFavorite: false })) }),
        update: () => ({ set: (patch: Partial<Row>) => ({ where: async (condition: Condition) => { for (const row of matching(condition)) Object.assign(row, structuredClone(patch)); } }) }),
        select: () => ({ from: () => ({ where: (condition: Condition) => ({ orderBy: async () => structuredClone(matching(condition)) }) }) }),
    } };
    (globalThis as unknown as Record<string, unknown>).__archiveOffline = state;
    const cjsModule = { exports: {} as {
        saveReport: (report: ReportType, id?: string) => Promise<{ success: boolean; reportId?: string }>;
        getReportById: (id?: string) => Promise<{ success: boolean; report?: ReportType } | null>;
        getReports: () => Promise<{ success: boolean; reports?: { totalExposure?: number | null; totalUnrealizedPnL?: number | null; numberOfMessages: number }[] }>;
    } };
    try {
        new Function("require", "module", "exports", bundle.outputFiles[0].text)(createRequire(path.join(process.cwd(), "package.json")), cjsModule, cjsModule.exports);
        const { saveReport, getReportById, getReports } = cjsModule.exports;
        const context = buildAIContext([{ id: "trade", symbolName: "QUOTELESS", positionType: "buy", quantity: "1", entryPrice: "100", openDate: "2026-01-01", openTime: "09:30", isActiveTrade: true, notes: "Snapshot", rating: 0 }], {}, []);
        const report: ReportType = { moneyManagement: [{ type: "system", content: ["Local report"] }], instruments: [], timeManagement: null, aiContext: context, openPositions: context.openPositions, portfolioSummary: context.portfolioSummary };
        const saved = await saveReport(report);
        assert.equal(saved.success, true);
        assert.equal(saved.reportId, "new-report");
        assert.equal(state.ensured, 1);
        const restored = await getReportById(saved.reportId);
        assert.deepEqual(restored, { success: true, report });
        assert.equal(restored?.report?.aiContext?.portfolioSummary.totalPositionValue, null);
        assert.equal((await getReports()).reports?.[0].totalExposure, null, "list must not replace unknown exposure with zero");
        assert.equal((await getReports()).reports?.[0].totalUnrealizedPnL, null);
        report.moneyManagement.push({ type: "user", content: ["Question"] }, { type: "system", content: ["Answer"] });
        assert.equal((await saveReport(report, saved.reportId)).success, true);
        assert.equal(rows.size, 1, "updating an archive must not create another report");
        assert.equal((await getReports()).reports?.[0].numberOfMessages, 3);
        assert.deepEqual((await getReportById(saved.reportId))?.report, report);

        const original: ReportType = { moneyManagement: [{ type: "system", content: ["Original report"] }], instruments: [], timeManagement: null, openPositions: [], portfolioSummary: null };
        rows.set("original", { id: "original", userId: "local-user", createdAt: "2025-01-01", isFavorite: false, reportData: original });
        assert.deepEqual((await getReportById("original"))?.report, original);
        assert.equal((await saveReport({ ...original, instruments: [{ type: "system", content: ["New answer"] }] }, "original")).success, true);
        assert.equal(rows.size, 2);
        assert.equal((await getReportById("missing"))?.success, false);
        assert.equal(await getReportById(undefined), null);
        assert.equal((await saveReport(report, "missing")).success, false);
    } finally {
        delete (globalThis as unknown as Record<string, unknown>).__archiveOffline;
    }
});
