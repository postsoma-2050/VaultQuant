import type { ImportPreviewResult } from "@/server/actions/importExport";

interface PreparedImport {
    content: string;
    fileType: "csv" | "json";
    preview: ImportPreviewResult;
}

/** Owns the exact content approved by the latest successful preview. */
export function createImportPreviewSession() {
    let generation = 0;
    let prepared: PreparedImport | null = null;
    let committing = false;

    return {
        isCommitting: () => committing,
        isCurrent: (request: number) => request === generation,
        invalidate() {
            generation += 1;
            prepared = null;
        },
        start() {
            if (committing) return null;
            generation += 1;
            prepared = null;
            return generation;
        },
        async prepare(
            request: number,
            file: Pick<File, "name" | "text">,
            previewAction: (content: string, fileType: "csv" | "json") => Promise<ImportPreviewResult>
        ) {
            const content = await file.text();
            if (request !== generation) return null;
            const fileType = file.name.split(".").pop()?.toLowerCase() === "json" ? "json" : "csv";
            const preview = await previewAction(content, fileType);
            if (request !== generation) return null;
            if (preview.success) prepared = { content, fileType, preview };
            return preview;
        },
        beginCommit() {
            if (committing || !prepared) return null;
            committing = true;
            return prepared;
        },
        endCommit() {
            committing = false;
        },
    };
}
