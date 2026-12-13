import assert from "node:assert/strict";
import { test } from "node:test";
import { createRequire } from "node:module";
import path from "node:path";
import { build } from "esbuild";
import { NextRequest } from "next/server";

// Bundle route implementations with an SDK double; database imports are fatal.
// No production configuration is loaded, and every fetch is replaced before POST/GET.
test("AI and market routes preserve context and normalize both provider formats offline", async () => {
    const bundle = await build({
        stdin: { resolveDir: process.cwd(), contents: `
            export { POST as generate } from "./src/app/api/claude/route";
            export { POST as followUp } from "./src/app/api/follow-up-claude/route";
            export { GET as market } from "./src/app/api/market-price/route";
        ` },
        bundle: true, platform: "node", format: "cjs", write: false, packages: "external",
        plugins: [{ name: "offline-provider", setup(builder) {
            builder.onResolve({ filter: /(?:drizzle\/db|server\/actions|@libsql)/ }, () => { throw new Error("Database module forbidden in AI route tests"); });
            builder.onResolve({ filter: /^@anthropic-ai\/sdk$/ }, () => ({ path: "anthropic", namespace: "mock" }));
            builder.onLoad({ filter: /.*/, namespace: "mock" }, () => ({ contents: `
                export default class Anthropic {
                    messages = { create: async (payload) => {
                        globalThis.__aiOffline.nativeCalls.push(payload);
                        return { content: globalThis.__aiOffline.nativeContent };
                    } };
                }
            ` }));
        } }],
    });
    const cjsModule = { exports: {} as Record<string, (request: Request) => Promise<Response>> };
    new Function("require", "module", "exports", bundle.outputFiles[0].text)(createRequire(path.join(process.cwd(), "package.json")), cjsModule, cjsModule.exports);
    const { generate, followUp, market } = cjsModule.exports;
    const originalFetch = globalThis.fetch;
    const envNames = ["AI_API_KEY", "CLAUDE_API_KEY", "AI_MODEL", "AI_BASE_URL"] as const;
    const originalEnv = Object.fromEntries(envNames.map((name) => [name, process.env[name]]));
    const native = { nativeCalls: [] as { messages: { content: string }[] }[], nativeContent: [] as unknown[] };
    (globalThis as unknown as Record<string, unknown>).__aiOffline = native;
    const requests: { url: string; body: Record<string, unknown> }[] = [];
    let providerText = "";
    let upstreamStatus = 200;
    globalThis.fetch = async (url, options) => {
        assert.equal(String(url), "https://offline.invalid/v1/chat/completions", "unexpected network attempt blocked");
        requests.push({ url: String(url), body: JSON.parse(String(options?.body)) });
        return Response.json({ choices: [{ message: { content: providerText } }] }, { status: upstreamStatus });
    };
    const request = (body: unknown) => new Request("http://offline.invalid/api", { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } });
    const context = {
        capturedAt: "2026-01-04T12:00:00Z",
        openPositions: [{ symbolName: "MISSING", markPrice: null, unrealizedPnL: null }],
        portfolioSummary: { totalOpenPositions: 1, totalPositionValue: null, totalUnrealizedPnL: null, unpricedPositions: 1 },
        closedTrades: [{ tradeId: "t", eventId: "reduce", result: "150", openTime: "09:30", closeTime: "11:00" }],
        trades: [{ id: "t", strategyId: "s", notes: "Entry note", closeEvents: [{ eventType: "reduce", result: 150 }], appliedOpenRules: [{ satisfied: true }] }],
        strategies: [{ id: "s", strategyName: "Signal", openPositionRules: [{ rule: "Wait" }] }],
    };
    const analysis = { claudeComments: { generalObservations: ["Observation"], recommendations: ["Recommendation"] }, liveExposureChecklist: [{ status: "warning", title: "Quote missing", message: "Coverage incomplete" }] };
    const quiet = console.error;
    console.error = () => {};
    try {
        delete process.env.CLAUDE_API_KEY;
        process.env.AI_API_KEY = "offline-test-key";
        process.env.AI_BASE_URL = "https://offline.invalid/v1/";
        process.env.AI_MODEL = "offline-model";
        providerText = `\`\`\`json\n${JSON.stringify(analysis)}\n\`\`\``;
        const generated = await generate(request(context));
        assert.equal(generated.status, 200);
        assert.deepEqual(await generated.json(), analysis);
        const firstMessages = requests[0].body.messages as { content: string }[];
        assert.deepEqual(JSON.parse(firstMessages[1].content), context);
        assert.match(firstMessages[0].content, /Null marks/);
        assert.match(firstMessages[0].content, /partial reductions/);
        assert.match(firstMessages[0].content, /appliedOpenRules/);

        providerText = '```json\n{"answer":["Archived answer"]}\n```';
        const followContext = { ...context, followUpQuestion: "What changed?", category: "instruments", prevResponse: '[{"type":"system","content":["Old analysis"]}]' };
        const followed = await followUp(request(followContext));
        assert.equal(followed.status, 200);
        assert.deepEqual(await followed.json(), { content: [{ type: "text", text: '{"answer":["Archived answer"]}' }] });
        assert.deepEqual(JSON.parse((requests[1].body.messages as { content: string }[])[1].content), followContext);

        const legacy = await followUp(request({ followUpQuestion: "History?", trades: [{ id: "open" }, { id: "closed", isClosed: true }, { id: "dated", closeDate: "2026-01-01" }] }));
        assert.equal(legacy.status, 200);
        const legacyPayload = JSON.parse((requests.at(-1)!.body.messages as { content: string }[])[1].content);
        assert.deepEqual(legacyPayload.closedTrades.map((trade: { id: string }) => trade.id), ["closed", "dated"]);
        await generate(request([{ result: "0" }])); // legacy report request array
        assert.deepEqual(JSON.parse((requests.at(-1)!.body.messages as { content: string }[])[1].content).closedTrades, [{ result: "0" }]);

        const callCount = requests.length;
        for (const body of [null, true, "bad", { closedTrades: "bad" }, { trades: [null] }]) assert.equal((await generate(request(body))).status, 400);
        for (const body of [null, {}, { followUpQuestion: " " }, { followUpQuestion: 42 }]) assert.equal((await followUp(request(body))).status, 400);
        assert.equal((await generate(new Request("http://offline.invalid/api", { method: "POST", body: "{" }))).status, 400);
        assert.equal(requests.length, callCount, "invalid input must never call a provider");

        providerText = '{"claudeComments":{}}';
        assert.equal((await generate(request(context))).status, 502);
        providerText = '{"answer":[42]}';
        assert.equal((await followUp(request(followContext))).status, 502);
        providerText = "not json";
        assert.equal((await followUp(request(followContext))).status, 502);
        providerText = "";
        assert.equal((await generate(request(context))).status, 502);
        upstreamStatus = 503;
        assert.equal((await generate(request(context))).status, 502);
        upstreamStatus = 200;

        delete process.env.AI_BASE_URL;
        native.nativeContent = [{ type: "thinking", thinking: "internal" }, { type: "text", text: `\`\`\`json\n${JSON.stringify(analysis)}\n\`\`\`` }];
        assert.deepEqual(await (await generate(request(context))).json(), analysis);
        native.nativeContent = [{ type: "thinking", thinking: "internal" }, { type: "text", text: '```json\n{"answer":["Native answer"]}\n```' }];
        const nativeResponse = await followUp(request(followContext));
        assert.equal(nativeResponse.status, 200);
        assert.deepEqual(JSON.parse((await nativeResponse.json()).content[0].text), { answer: ["Native answer"] });
        assert.deepEqual(JSON.parse(native.nativeCalls.at(-1)!.messages[0].content), followContext);
        delete process.env.AI_API_KEY;
        const nativeCount = native.nativeCalls.length;
        assert.equal((await generate(request(context))).status, 400);
        assert.equal((await followUp(request(followContext))).status, 400);
        assert.equal(native.nativeCalls.length, nativeCount);

        const marketRequests: string[] = [];
        const quotes: Record<string, unknown> = { BTC: 42, NEG: -1, ZERO: 0, BAD: "Infinity", EMPTY: " ", OK: "123.45" };
        globalThis.fetch = async (url) => {
            assert(String(url).startsWith("https://query1.finance.yahoo.com/v8/finance/chart/"));
            const symbol = decodeURIComponent(new URL(String(url)).pathname.split("/").at(-1)!);
            marketRequests.push(symbol);
            if (symbol === "FAIL") throw new Error("Injected quote failure");
            const raw = symbol === "BTC-USD" ? quotes.BTC : quotes[symbol];
            return Response.json({ chart: { result: [{ meta: { regularMarketPrice: raw } }] } });
        };
        const marketRequest = (symbols: string) => new NextRequest(`http://offline.invalid/api/market-price?symbols=${encodeURIComponent(symbols)}`);
        assert.deepEqual(await (await market(marketRequest("btc,NEG,ZERO,BAD,EMPTY,OK,FAIL"))).json(), { btc: 42, NEG: null, ZERO: null, BAD: null, EMPTY: null, OK: 123.45, FAIL: null });
        const marketCount = marketRequests.length;
        assert.deepEqual(await (await market(marketRequest("BTC,OK"))).json(), { BTC: 42, OK: 123.45 });
        assert.equal(marketRequests.length, marketCount, "valid normalized quotes reuse cache");
        assert.deepEqual(await (await market(marketRequest(""))).json(), {});
    } finally {
        globalThis.fetch = originalFetch;
        console.error = quiet;
        delete (globalThis as unknown as Record<string, unknown>).__aiOffline;
        for (const name of envNames) {
            if (originalEnv[name] === undefined) delete process.env[name];
            else process.env[name] = originalEnv[name];
        }
    }
});
