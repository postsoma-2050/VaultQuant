"use client";

import React, { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createImportPreviewSession } from "./importPreviewSession";
import { toast } from "sonner";
import { importTradesAction, previewImportAction, exportFullBackupAction, exportTradesCSVAction, ImportPreviewResult } from "@/server/actions/importExport";
import { useAppDispatch } from "@/redux/store";
import { setListOfTrades, setInitialMonthViewSummary, setInitialYearViewSummary, setInitialTotalOfParticularYearSummary, setTradeDetailsForEachDay } from "@/redux/slices/tradeRecordsSlice";
import { setStrategyState } from "@/redux/slices/strategySlice";
import { getTradeSummary } from "@/features/calendar/getTradeSummary";
import { getTradeDetailsForEachDay } from "@/features/calendar/getTradeDetailsForEachDay";
import { getAllTradeRecords } from "@/server/actions/trades";
import { getAllStrategies } from "@/server/actions/strategies";
import { Upload, Download, FileText, CheckCircle2, Loader2, Eye, AlertCircle } from "lucide-react";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";

interface ImportExportModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export default function ImportExportModal({ isOpen, onClose }: ImportExportModalProps) {
    const router = useRouter();
    const dispatch = useAppDispatch();
    const [activeTab, setActiveTab] = useState<"import" | "export">("import");
    const [file, setFile] = useState<File | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [progressStatus, setProgressStatus] = useState<string>("");
    const [clearExisting, setClearExisting] = useState(false);
    const [armedReplace, setArmedReplace] = useState(false);
    const [previewError, setPreviewError] = useState<string | null>(null);
    const [previewData, setPreviewData] = useState<ImportPreviewResult | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const previewSession = useRef(createImportPreviewSession()).current;

    const resetSelection = () => {
        previewSession.invalidate();
        setFile(null);
        setPreviewData(null);
        setPreviewError(null);
        setClearExisting(false);
        setArmedReplace(false);
        setIsLoading(false);
        setProgressStatus("");
        if (fileInputRef.current) fileInputRef.current.value = "";
    };

    useEffect(() => {
        if (!isOpen) {
            previewSession.invalidate();
            setFile(null);
            setPreviewData(null);
            setPreviewError(null);
            setClearExisting(false);
            setArmedReplace(false);
            setIsLoading(false);
            setProgressStatus("");
            if (fileInputRef.current) fileInputRef.current.value = "";
        }
        return () => previewSession.invalidate();
    }, [isOpen, previewSession]);

    const handleClose = () => {
        if (previewSession.isCommitting()) return;
        resetSelection();
        onClose();
    };

    const processFilePreview = async (selectedFile: File) => {
        const request = previewSession.start();
        if (request === null) return;
        setFile(selectedFile);
        setPreviewData(null);
        setPreviewError(null);
        setClearExisting(false);
        setArmedReplace(false);
        setIsLoading(true);
        setProgressStatus("Validating import file...");

        try {
            const preview = await previewSession.prepare(request, selectedFile, previewImportAction);
            if (!preview || !previewSession.isCurrent(request)) return;
            if (preview.success) {
                setPreviewData(preview);
                const entityTotal = Object.values(preview.entityCounts).reduce(
                    (sum, count) => sum + count,
                    0
                );
                toast.success(
                    preview.isFullBackup
                        ? `Backup preview ready: ${entityTotal} records across ${Object.values(preview.entityCounts).filter((count) => count > 0).length} entity types`
                        : `Preview ready: ${preview.sanitizedCount} ${preview.sanitizedCount === 1 ? "trade" : "trades"}`
                );
            } else {
                const errMsg = preview.error || "Failed to preview file.";
                setPreviewError(errMsg);
                toast.error(errMsg);
                if (fileInputRef.current) fileInputRef.current.value = "";
            }
        } catch (err: unknown) {
            if (!previewSession.isCurrent(request)) return;
            const msg = err instanceof Error ? err.message : "Unknown error";
            setPreviewError(`File preview error: ${msg}`);
            toast.error("File preview error: " + msg);
            if (fileInputRef.current) fileInputRef.current.value = "";
        } finally {
            if (previewSession.isCurrent(request)) {
                setIsLoading(false);
                setProgressStatus("");
            }
        }
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            processFilePreview(e.target.files[0]);
        }
    };

    const handleDrop = (e: React.DragEvent<HTMLButtonElement>) => {
        e.preventDefault();
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
            processFilePreview(e.dataTransfer.files[0]);
        }
    };

    const handleDragOver = (e: React.DragEvent<HTMLButtonElement>) => {
        e.preventDefault();
    };

    const handleConfirmImport = async () => {
        if (clearExisting && !armedReplace) {
            setArmedReplace(true);
            return;
        }

        const prepared = previewSession.beginCommit();
        if (!prepared) {
            return;
        }

        setIsLoading(true);
        setProgressStatus("Importing records...");

        try {
            const result = await importTradesAction(prepared.content, prepared.fileType, clearExisting);

            if (result.success) {
                setProgressStatus("Refreshing workspace data...");
                
                const [updatedTrades, updatedStrategies] = await Promise.all([
                    getAllTradeRecords(),
                    getAllStrategies(),
                ]);
                dispatch(setListOfTrades(updatedTrades));
                if (Array.isArray(updatedStrategies)) {
                    dispatch(setStrategyState(updatedStrategies));
                }

                if (updatedTrades && updatedTrades.length > 0) {
                    dispatch(setInitialMonthViewSummary(getTradeSummary("day", updatedTrades)));
                    dispatch(setInitialYearViewSummary(getTradeSummary("month", updatedTrades)));
                    dispatch(setInitialTotalOfParticularYearSummary(getTradeSummary("year", updatedTrades)));
                    dispatch(setTradeDetailsForEachDay(getTradeDetailsForEachDay(updatedTrades)));
                } else {
                    dispatch(setInitialMonthViewSummary({}));
                    dispatch(setInitialYearViewSummary({}));
                    dispatch(setInitialTotalOfParticularYearSummary({}));
                    dispatch(setTradeDetailsForEachDay({}));
                }

                if (previewData?.isFullBackup) {
                    const counts = previewData.entityCounts;
                    toast.success(
                        `Backup restored (${counts.trades} trades, ${counts.strategies} strategies, ${counts.journals} journals, ${counts.reports} reports).`
                    );
                } else {
                    toast.success(`Imported ${result.importedCount} trade campaigns.`);
                }

                router.refresh();
                resetSelection();
                onClose();
            } else {
                toast.error(result.error || "Failed to import file. Please check file format.");
            }
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : "Unknown error";
            toast.error("Import error: " + msg);
        } finally {
            previewSession.endCommit();
            setIsLoading(false);
            setProgressStatus("");
        }
    };

    const handleExportCSV = async () => {
        try {
            setIsLoading(true);
            setProgressStatus("Preparing CSV export...");
            const csvContent = await exportTradesCSVAction();
            const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.setAttribute("download", `VaultQuant_Trades_${new Date().toISOString().split("T")[0]}.csv`);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            toast.success("CSV trades export completed.");
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : "Unknown error";
            toast.error("Failed to export CSV: " + msg);
        } finally {
            setIsLoading(false);
            setProgressStatus("");
        }
    };

    const handleExportJSON = async () => {
        try {
            setIsLoading(true);
            setProgressStatus("Preparing full JSON backup...");
            const jsonContent = await exportFullBackupAction();
            const blob = new Blob([jsonContent], { type: "application/json;charset=utf-8;" });
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.setAttribute("download", `VaultQuant_Backup_${new Date().toISOString().split("T")[0]}.json`);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            toast.success("Full JSON backup export completed.");
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : "Unknown error";
            toast.error("Failed to export JSON backup: " + msg);
        } finally {
            setIsLoading(false);
            setProgressStatus("");
        }
    };

    return (
        <Dialog
            open={isOpen}
            onOpenChange={(open) => {
                if (!open) handleClose();
            }}
        >
            <DialogContent
                aria-busy={isLoading}
                onEscapeKeyDown={(e) => {
                    if (previewSession.isCommitting()) e.preventDefault();
                }}
                onPointerDownOutside={(e) => {
                    if (previewSession.isCommitting()) e.preventDefault();
                }}
                className={`flex flex-col max-h-[calc(100dvh-2rem)] overflow-hidden p-0 gap-0 bg-white border border-zinc-200 ${previewData ? "max-w-3xl" : "max-w-xl"}`}
            >
                {/* Header */}
                <DialogHeader className="shrink-0 px-6 py-4 pr-12 border-b border-zinc-200 text-left">
                    <div className="flex items-center gap-2.5">
                        <div className="p-2 bg-zinc-100 text-zinc-800 rounded-lg border border-zinc-200">
                            <Upload size={18} aria-hidden="true" />
                        </div>
                        <div>
                            <DialogTitle className="font-semibold text-base text-zinc-900">
                                Import &amp; Backup Restore
                            </DialogTitle>
                            <DialogDescription className="text-xs text-zinc-500 mt-0.5">
                                CSV trade import or full JSON workspace restore
                            </DialogDescription>
                        </div>
                    </div>
                </DialogHeader>

                {/* Tabs */}
                <div role="tablist" aria-label="Import and export mode" className="shrink-0 flex border-b border-zinc-200 px-6 pt-2 bg-white">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === "import"}
                        disabled={isLoading && previewSession.isCommitting()}
                        onClick={() => setActiveTab("import")}
                        className={`pb-2.5 px-4 text-sm font-medium border-b-2 transition-colors disabled:opacity-50 ${
                            activeTab === "import"
                                ? "border-zinc-900 text-zinc-900"
                                : "border-transparent text-zinc-500 hover:text-zinc-800"
                        }`}>
                        Import / Restore
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === "export"}
                        disabled={isLoading && previewSession.isCommitting()}
                        onClick={() => setActiveTab("export")}
                        className={`pb-2.5 px-4 text-sm font-medium border-b-2 transition-colors disabled:opacity-50 ${
                            activeTab === "export"
                                ? "border-zinc-900 text-zinc-900"
                                : "border-transparent text-zinc-500 hover:text-zinc-800"
                        }`}>
                        Export
                    </button>
                </div>

                {/* Scrollable Body */}
                <div className="flex-1 min-h-0 overflow-y-auto p-6">
                    {activeTab === "import" ? (
                        <div className="space-y-4">
                            {!previewData ? (
                                <>
                                    <input
                                        type="file"
                                        ref={fileInputRef}
                                        onChange={handleFileChange}
                                        accept=".csv,.json"
                                        className="hidden"
                                    />
                                    <button
                                        type="button"
                                        disabled={isLoading}
                                        onDrop={handleDrop}
                                        onDragOver={handleDragOver}
                                        onClick={() => fileInputRef.current?.click()}
                                        className="w-full border-2 border-dashed border-zinc-300 hover:border-zinc-500 rounded-lg p-8 flex flex-col items-center justify-center gap-3 cursor-pointer bg-zinc-50/70 hover:bg-zinc-100/70 transition-colors disabled:opacity-60"
                                    >
                                        <div className="p-3 bg-white rounded-full border border-zinc-200">
                                            <FileText className="w-6 h-6 text-zinc-700" aria-hidden="true" />
                                        </div>
                                        <div className="text-center">
                                            <p className="text-sm font-medium text-zinc-800">
                                                {file ? file.name : "Click to choose file or drag & drop here"}
                                            </p>
                                            <p className="text-xs text-zinc-500 mt-1">
                                                CSV broker trades or a VaultQuant full JSON backup
                                            </p>
                                        </div>
                                    </button>

                                    {previewError && (
                                        <div role="alert" className="flex items-start justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                                            <div className="flex items-start gap-2">
                                                <AlertCircle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" aria-hidden="true" />
                                                <span>{previewError}</span>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    resetSelection();
                                                    fileInputRef.current?.click();
                                                }}
                                                className="shrink-0 font-semibold underline hover:text-rose-950"
                                            >
                                                Try another file
                                            </button>
                                        </div>
                                    )}

                                    {/* Features Banner */}
                                    <div className="bg-zinc-50 border border-zinc-200 rounded-lg p-3 text-xs text-zinc-700 space-y-1">
                                        <div className="font-semibold flex items-center gap-1.5 text-zinc-900">
                                            <CheckCircle2 size={14} className="text-emerald-700" aria-hidden="true" />
                                            Previewed before saving
                                        </div>
                                        <p className="text-zinc-600">
                                            CSV broker rows are grouped into VWAP campaigns for review before committing. Full JSON backups restore trades, strategies, journals, reports, and account settings together.
                                        </p>
                                    </div>
                                </>
                            ) : (
                                <div className="space-y-4">
                                    {/* Stats Header */}
                                    <div className="flex flex-wrap items-center justify-between gap-2 bg-zinc-50 p-3 rounded-lg border border-zinc-200 text-xs">
                                        <div className="flex items-center gap-2">
                                            <Eye className="w-4 h-4 text-zinc-700" aria-hidden="true" />
                                            <span className="font-semibold text-zinc-800">{file?.name}</span>
                                        </div>
                                        {previewData.isFullBackup ? (
                                            <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1 text-zinc-600 font-mono tabular-nums">
                                                <span>Trades: <b>{previewData.entityCounts.trades}</b></span>
                                                <span>Strategies: <b>{previewData.entityCounts.strategies}</b></span>
                                                <span>Journals: <b>{previewData.entityCounts.journals}</b></span>
                                                <span>Reports: <b>{previewData.entityCounts.reports}</b></span>
                                                <span>Profile: <b>{previewData.entityCounts.users}</b></span>
                                            </div>
                                        ) : (
                                            <div className="flex items-center gap-3 text-zinc-600 font-mono tabular-nums">
                                                <span>Raw Rows: <b>{previewData.rawRecordCount}</b></span>
                                                <span aria-hidden="true">•</span>
                                                <span>Sanitized: <b>{previewData.sanitizedCount}</b></span>
                                                <span aria-hidden="true">•</span>
                                                <span className="text-zinc-900 font-bold">Campaigns: {previewData.campaigns.length}</span>
                                            </div>
                                        )}
                                    </div>

                                    {/* Preview Table */}
                                    {previewData.isFullBackup && previewData.campaigns.length === 0 ? (
                                        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                                            This backup contains no trades. Its included sections will still be restored as previewed.
                                        </div>
                                    ) : (
                                        <div className="border border-zinc-200 rounded-lg overflow-hidden">
                                            <div className="max-h-60 overflow-auto">
                                                <table className="min-w-[680px] w-full text-left text-xs">
                                                    <thead className="bg-zinc-100 text-zinc-600 font-semibold sticky top-0 border-b border-zinc-200">
                                                        <tr>
                                                            <th className="px-3 py-2">Symbol</th>
                                                            <th className="px-3 py-2">Side</th>
                                                            <th className="px-3 py-2">Status</th>
                                                            <th className="px-3 py-2">Open / Close Date</th>
                                                            <th className="px-3 py-2 text-right">Qty</th>
                                                            <th className="px-3 py-2 text-right">VWAP Entry</th>
                                                            <th className="px-3 py-2 text-right">Realized P&amp;L</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-zinc-100">
                                                        {previewData.campaigns.map((c, idx) => {
                                                            const pnlNum = c.result !== undefined && c.result !== "" ? Number(c.result) : 0;
                                                            const isSell = (c.positionType || "").toLowerCase() === "sell";
                                                            return (
                                                                <tr key={c.id || idx} className="hover:bg-zinc-50 font-mono tabular-nums">
                                                                    <td className="px-3 py-2.5 font-bold text-zinc-900">
                                                                        {c.symbolName}
                                                                    </td>
                                                                    <td className="px-3 py-2.5">
                                                                        <span className={`px-1.5 py-0.5 rounded text-xs font-semibold ${
                                                                            isSell ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-700"
                                                                        }`}>
                                                                            {isSell ? "Short" : "Long"}
                                                                        </span>
                                                                    </td>
                                                                    <td className="px-3 py-2.5">
                                                                        {c.isActiveTrade ? (
                                                                            <span className="px-1.5 py-0.5 rounded text-xs font-semibold bg-blue-50 text-blue-700">
                                                                                Open
                                                                            </span>
                                                                        ) : (
                                                                            <span className="px-1.5 py-0.5 rounded text-xs font-semibold bg-zinc-100 text-zinc-600">
                                                                                Closed
                                                                            </span>
                                                                        )}
                                                                    </td>
                                                                    <td className="px-3 py-2.5 text-zinc-600 text-xs">
                                                                        {c.openDate} {c.closeDate ? `→ ${c.closeDate}` : ""}
                                                                    </td>
                                                                    <td className="px-3 py-2.5 text-right font-medium">
                                                                        {c.quantity ?? "—"}
                                                                    </td>
                                                                    <td className="px-3 py-2.5 text-right">
                                                                        {c.entryPrice !== undefined && c.entryPrice !== "" ? `$${c.entryPrice}` : "—"}
                                                                    </td>
                                                                    <td className="px-3 py-2.5 text-right font-bold">
                                                                        {c.isActiveTrade ? (
                                                                            <span className="text-zinc-400">—</span>
                                                                        ) : pnlNum > 0 ? (
                                                                            <span className="text-emerald-700">+${pnlNum.toFixed(2)}</span>
                                                                        ) : pnlNum < 0 ? (
                                                                            <span className="text-rose-700">-${Math.abs(pnlNum).toFixed(2)}</span>
                                                                        ) : (
                                                                            <span className="text-zinc-700">$0.00</span>
                                                                        )}
                                                                    </td>
                                                                </tr>
                                                            );
                                                        })}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                    )}

                                    {/* Options Checkbox */}
                                    <div className="flex flex-col gap-2 px-1 pt-1">
                                        <label className="flex items-center gap-2 cursor-pointer text-xs text-zinc-700 select-none">
                                            <input
                                                type="checkbox"
                                                disabled={isLoading}
                                                checked={clearExisting}
                                                onChange={(e) => {
                                                    setClearExisting(e.target.checked);
                                                    setArmedReplace(false);
                                                }}
                                                className="w-4 h-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-400 cursor-pointer"
                                            />
                                            <span>
                                                {previewData.isFullBackup
                                                    ? `Replace all trades, strategies, journals${previewData.preservedSections?.includes("reports") ? "" : ", and saved reports"} with this backup`
                                                    : "Replace all existing trades with this CSV (strategies, journals, and reports stay unchanged)"}
                                            </span>
                                        </label>
                                        <p className="text-xs text-zinc-500">
                                            Unchecked merges records by ID without deleting existing data. Checked permanently replaces the stated scope.
                                        </p>
                                        {!!previewData.preservedSections?.length && (
                                            <p className="text-xs text-amber-800">
                                                This legacy backup does not contain {previewData.preservedSections.join(" or ")}. Existing records in those sections will be preserved.
                                            </p>
                                        )}
                                        <div className="flex justify-end">
                                            <button
                                                type="button"
                                                disabled={isLoading}
                                                onClick={resetSelection}
                                                className="inline-flex min-h-6 cursor-pointer items-center text-xs text-zinc-600 underline hover:text-zinc-900">
                                                Select another file
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Progress / Loading indicator */}
                            {isLoading && (
                                <div role="status" className="flex items-center gap-3 p-3 bg-zinc-100 rounded-lg text-xs text-zinc-700">
                                    <Loader2 className="w-4 h-4 animate-spin text-zinc-700" aria-hidden="true" />
                                    <span>{progressStatus || "Working..."}</span>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="space-y-4">
                            <p className="text-xs text-zinc-600">
                                CSV exports trades only. The full JSON backup includes every local trade, strategy, journal, saved report, and profile setting.
                            </p>

                            {isLoading && (
                                <div role="status" className="flex items-center gap-3 p-3 bg-zinc-100 rounded-lg text-xs text-zinc-700">
                                    <Loader2 className="w-4 h-4 animate-spin text-zinc-700" aria-hidden="true" />
                                    <span>{progressStatus || "Exporting..."}</span>
                                </div>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                                <button
                                    type="button"
                                    onClick={handleExportCSV}
                                    disabled={isLoading}
                                    className="p-5 border border-zinc-200 hover:border-zinc-900 rounded-lg bg-white text-left transition-colors group flex flex-col justify-between h-32 cursor-pointer disabled:opacity-60">
                                    <div className="flex items-center justify-between">
                                        <FileText className="w-6 h-6 text-emerald-700" aria-hidden="true" />
                                        <Download className="w-4 h-4 text-zinc-400 group-hover:text-zinc-900 transition-colors" aria-hidden="true" />
                                    </div>
                                    <div>
                                        <h4 className="font-semibold text-sm text-zinc-900">
                                            Export CSV Format
                                        </h4>
                                        <p className="text-xs text-zinc-500 mt-0.5">
                                            Trades only; compatible with Excel and spreadsheets
                                        </p>
                                    </div>
                                </button>

                                <button
                                    type="button"
                                    onClick={handleExportJSON}
                                    disabled={isLoading}
                                    className="p-5 border border-zinc-200 hover:border-zinc-900 rounded-lg bg-white text-left transition-colors group flex flex-col justify-between h-32 cursor-pointer disabled:opacity-60">
                                    <div className="flex items-center justify-between">
                                        <FileText className="w-6 h-6 text-blue-700" aria-hidden="true" />
                                        <Download className="w-4 h-4 text-zinc-400 group-hover:text-zinc-900 transition-colors" aria-hidden="true" />
                                    </div>
                                    <div>
                                        <h4 className="font-semibold text-sm text-zinc-900">
                                            Full JSON Backup
                                        </h4>
                                        <p className="text-xs text-zinc-500 mt-0.5">
                                            Complete restorable backup: trades, strategies, journals, reports, and profile
                                        </p>
                                    </div>
                                </button>
                            </div>
                        </div>
                    )}
                </div>

                {/* Sticky Footer for Import Confirmation */}
                {activeTab === "import" && previewData && (
                    <div className="shrink-0 border-t border-zinc-200 bg-zinc-50 px-6 py-4">
                        {armedReplace && clearExisting && (
                            <p className="text-xs font-medium text-rose-700 mb-2">
                                Destructive action: Existing records in the selected scope will be permanently replaced. Click again to confirm.
                            </p>
                        )}
                        <button
                            type="button"
                            onClick={handleConfirmImport}
                            disabled={isLoading}
                            className={`w-full py-2.5 disabled:opacity-50 text-white font-medium rounded-lg text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer ${
                                armedReplace && clearExisting
                                    ? "bg-rose-700 hover:bg-rose-800"
                                    : "bg-zinc-900 hover:bg-zinc-800"
                            }`}
                        >
                            {isLoading ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                                    Importing...
                                </>
                            ) : armedReplace && clearExisting ? (
                                <>
                                    <Upload size={16} aria-hidden="true" />
                                    Confirm Permanent Replace &amp; Import
                                </>
                            ) : (
                                <>
                                    <Upload size={16} aria-hidden="true" />
                                    {previewData.isFullBackup
                                        ? `Restore ${previewData.entityCounts.trades} Trades, ${previewData.entityCounts.strategies} Strategies, ${previewData.entityCounts.journals} Journals & ${previewData.entityCounts.reports} Reports`
                                        : `Confirm & Import ${previewData.campaigns.length} ${previewData.campaigns.length === 1 ? "Campaign" : "Campaigns"}`}
                                </>
                            )}
                        </button>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}
