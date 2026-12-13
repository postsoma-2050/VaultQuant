import assert from "node:assert/strict";
import { test } from "node:test";
import type { ImportPreviewResult } from "@/server/actions/importExport";
import { createImportPreviewSession } from "./importPreviewSession";

function deferred<T>() {
    let resolve!: (value: T) => void;
    let reject!: (error: Error) => void;
    const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
    return { promise, resolve, reject };
}

const preview: ImportPreviewResult = {
    success: true,
    rawRecordCount: 1,
    sanitizedCount: 1,
    campaigns: [],
    entityCounts: { trades: 1, strategies: 0, journals: 0, reports: 0, users: 0 },
    isFullBackup: false,
};
const file = (name: string, content: string) => ({ name, text: async () => content });

test("a stale file read never starts a server preview or unlocks the latest request", async () => {
    const session = createImportPreviewSession();
    const read = deferred<string>();
    const first = session.start()!;
    let calls = 0;
    const pending = session.prepare(first, { name: "old.csv", text: () => read.promise }, async () => {
        calls += 1;
        return preview;
    });
    const current = session.start()!;
    read.resolve("old contents");
    assert.equal(await pending, null);
    assert.equal(calls, 0);
    assert.equal(session.isCurrent(first), false);
    assert.equal(session.isCurrent(current), true);
    assert.equal(session.beginCommit(), null);
});

test("out-of-order server responses keep the newer preview and its exact content", async () => {
    const session = createImportPreviewSession();
    const response = deferred<ImportPreviewResult>();
    const started = deferred<void>();
    const first = session.start()!;
    const pending = session.prepare(first, file("old.csv", "old"), async () => {
        started.resolve();
        return response.promise;
    });
    await started.promise;
    const second = session.start()!;
    await session.prepare(second, file("new.JSON", "new"), async () => preview);
    response.resolve({ ...preview, sanitizedCount: 99 });
    assert.equal(await pending, null);
    const prepared = session.beginCommit()!;
    assert.equal(prepared.content, "new");
    assert.equal(prepared.fileType, "json");
    assert.equal(prepared.preview, preview);
});

test("late failures are identifiable as stale without disturbing the current snapshot", async () => {
    const session = createImportPreviewSession();
    const response = deferred<ImportPreviewResult>();
    const started = deferred<void>();
    const first = session.start()!;
    const pending = session.prepare(first, file("old.csv", "old"), async () => {
        started.resolve();
        return response.promise;
    });
    await started.promise;
    await session.prepare(session.start()!, file("new.csv", "new"), async () => preview);
    response.reject(new Error("old request failed"));
    await assert.rejects(pending, /old request failed/);
    assert.equal(session.isCurrent(first), false);
    assert.equal(session.beginCommit()!.content, "new");
});

test("reset, close and unmount invalidation discard pending responses and approved content", async () => {
    const session = createImportPreviewSession();
    const response = deferred<ImportPreviewResult>();
    const started = deferred<void>();
    const first = session.start()!;
    const pending = session.prepare(first, file("old.csv", "old"), async () => {
        started.resolve();
        return response.promise;
    });
    await started.promise;
    session.invalidate();
    response.resolve(preview);
    assert.equal(await pending, null);
    assert.equal(session.beginCommit(), null);
    await session.prepare(session.start()!, file("new.csv", "new"), async () => preview);
    session.invalidate();
    assert.equal(session.beginCommit(), null);
});

test("a new selection or failed preview cannot import the previously approved file", async () => {
    const session = createImportPreviewSession();
    await session.prepare(session.start()!, file("valid.csv", "valid"), async () => preview);
    const request = session.start()!;
    assert.equal(session.beginCommit(), null);
    const failed = { ...preview, success: false, error: "invalid" };
    assert.equal(await session.prepare(request, file("bad.csv", "bad"), async () => failed), failed);
    assert.equal(session.beginCommit(), null);
});

test("commit uses the previewed bytes, blocks double submission and allows retry", async () => {
    const session = createImportPreviewSession();
    let reads = 0;
    await session.prepare(session.start()!, {
        name: "changing.csv",
        text: async () => ++reads === 1 ? "previewed" : "different",
    }, async () => preview);
    const prepared = session.beginCommit()!;
    assert.equal(prepared.content, "previewed");
    assert.equal(reads, 1);
    assert.equal(session.isCommitting(), true);
    assert.equal(session.beginCommit(), null);
    assert.equal(session.start(), null);
    session.endCommit();
    assert.equal(session.beginCommit(), prepared);
    session.endCommit();
    session.invalidate();
    assert.equal(session.beginCommit(), null);
});
