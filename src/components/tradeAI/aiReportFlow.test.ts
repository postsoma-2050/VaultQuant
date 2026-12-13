import assert from "node:assert/strict";
import { createServer } from "node:http";
import { build } from "esbuild";
import puppeteer from "puppeteer-core";
import type { AIPayload } from "@/types/tradeAI.types";
type FollowUpPayload = AIPayload & { prevResponse: string };

// Real report pages, follow-up form and quote hook; no Next server or DB is
// started. All server actions and all browser fetches are in-memory doubles.
async function run() {
    const bundle = await build({
        stdin: { resolveDir: process.cwd(), loader: "tsx", contents: `
            import React from "react";
            import { createRoot } from "react-dom/client";
            import Report from "./src/app/private/tradeAI/report/page";
            import ArchivedReport from "./src/app/private/reports-history/[reportId]/page";
            import { useMarketPrices } from "./src/hooks/useMarketPrices";
            const base = { id: "campaign", symbolName: " long ", positionType: "buy", quantity: "15", entryPrice: "150",
                openDate: "2026-01-01", openTime: "09:30", isActiveTrade: true, rating: 3, notes: "Entry rationale",
                strategyId: "s1", appliedOpenRules: [{ id: "r1", rule: "Wait for signal", satisfied: true, priority: "high" }],
                closeEvents: [
                    { id: "add", date: "2026-01-02", time: "09:30", quantityChange: 10, price: 200, result: 0, eventType: "add" },
                    { id: "reduce", date: "2026-01-03", time: "10:00", quantityChange: -5, price: 180, result: 150, eventType: "reduce" }] };
            const trades = [base, ...["0", "-10"].map((result, i) => ({ ...base, id: "closed-"+i, symbolName: "CLOSED",
                closeDate: "2026-01-04", isActiveTrade: false, closeEvents: [], result }))];
            window.qa = { calls: [], saves: [], saved: null, errors: [], generation: 0, view: "new", aiMode: "success", quoteMode: "missing", followMode: "success", intervals: [],
                state: { tradeRecords: { listOfTrades: trades }, strategies: { strategies: [{ id: "s1", strategyName: "Signal", description: "Plan", openPositionRules: base.appliedOpenRules, closePositionRules: [] }] } },
                symbols: Array.from({ length: 23 }, (_, i) => "S" + i), hookResult: null };
            window.qa.seed = JSON.parse(JSON.stringify(window.qa.state));
            const nativeSetInterval = window.setInterval;
            window.setInterval = (callback, ms) => {
                if (ms === 60000) window.qa.intervals.push(callback);
                return nativeSetInterval(callback, ms);
            };
            window.fetch = async (url, options) => {
                const body = options?.body ? JSON.parse(options.body) : null;
                window.qa.calls.push({ url: String(url), body });
                if (String(url).startsWith("/api/market-price")) {
                    const symbols = new URL(String(url), location.origin).searchParams.get("symbols").split(",");
                    if (window.qa.quoteMode === "pending") await new Promise(resolve => window.qa.releaseQuote = resolve);
                    if (window.qa.quoteMode === "error") throw new Error("Injected quote failure");
                    return Response.json(Object.fromEntries(symbols.map(symbol => [symbol.toLowerCase(), window.qa.quoteMode === "missing" ? null : 180])));
                }
                if (url === "/api/claude") {
                    if (window.qa.aiMode === "pending") await new Promise(resolve => window.qa.releaseAI = resolve);
                    if (window.qa.aiMode === "error") return Response.json({ error: "Injected AI failure" }, { status: 502 });
                    return Response.json({ claudeComments: { generalObservations: ["Initial AI observation"], recommendations: ["Initial AI recommendation"] },
                        liveExposureChecklist: [{ status: "warning", title: "Coverage", message: "Check quotes" }] });
                }
                if (url === "/api/follow-up-claude") {
                    if (window.qa.followMode === "pending") await new Promise(resolve => window.qa.releaseFollow = resolve);
                    if (window.qa.followMode === "error") return Response.json({ error: "Injected follow-up failure" }, { status: 502 });
                    if (window.qa.followMode === "invalid") return Response.json({ content: [{ type: "text", text: '{"answer":[42]}' }] });
                    return Response.json({ content: [{ type: "text", text: '{"answer":["Follow-up answer"]}' }] });
                }
                throw new Error("Unexpected request blocked: " + url);
            };
            function Quotes() {
                const result = useMarketPrices(window.qa.symbols);
                window.qa.hookResult = result;
                return <pre>{JSON.stringify(result)}</pre>;
            }
            const root = createRoot(document.getElementById("root"));
            window.qa.show = (view) => { window.qa.view = view; root.render(view === "new" ? <Report key={window.qa.generation} /> : view === "archive" ? <ArchivedReport /> : <Quotes />); };
            window.qa.show("new");
        ` },
        bundle: true, write: false, platform: "browser", jsx: "automatic", define: { "process.env.NODE_ENV": '"test"' },
        plugins: [{ name: "offline-report-components", setup(builder) {
            const mocks: Record<string, string> = {
                "@/redux/store": "export const useAppSelector = select => select(window.qa.state);",
                "@/server/actions/archive": `export async function saveReport(report, id) {
                    const snapshot = JSON.parse(JSON.stringify(report)); window.qa.saves.push(snapshot); window.qa.saved = snapshot;
                    return { success: true, reportId: id || "saved-report" };
                }
                export async function getReportById(id) { return { success: true, report: JSON.parse(JSON.stringify(window.qa.saved)) }; }`,
                "@/server/actions/user": "export async function checkIfUserHasTokens() { return { success: true, tokens: 100 }; }",
                "next/navigation": 'export const useParams = () => ({ reportId: "saved-report" });',
                "next/link": 'import React from "react"; export default function Link(props) { return React.createElement("a", props); }',
                sonner: 'export const toast = { success() {}, error(message) { window.qa.errors.push(message); } };',
            };
            builder.onResolve({ filter: /^(?:@\/server\/actions\/|@\/redux\/store$|next\/navigation$|next\/link$|sonner$|@libsql|@\/drizzle)/ }, args => {
                if (!(args.path in mocks)) throw new Error(`Forbidden service import: ${args.path}`);
                return { path: args.path, namespace: "offline-mock" };
            });
            builder.onLoad({ filter: /.*/, namespace: "offline-mock" }, args => ({ contents: mocks[args.path], loader: "js", resolveDir: process.cwd() }));
        } }],
    });
    const server = createServer((req, res) => {
        res.setHeader("Content-Type", req.url === "/bundle.js" ? "application/javascript" : "text/html");
        res.end(req.url === "/bundle.js" ? bundle.outputFiles[0].text : '<!doctype html><html><body><div id="root"></div><script src="/bundle.js"></script></body></html>');
    });
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    assert(address && typeof address !== "string");
    let browser: Awaited<ReturnType<typeof puppeteer.launch>> | undefined;
    try {
        browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
        const page = await browser.newPage();
        page.setDefaultTimeout(6000);
        const errors: string[] = [];
        page.on("pageerror", error => errors.push(String(error)));
        const origin = `http://127.0.0.1:${address.port}`;
        await page.setRequestInterception(true);
        page.on("request", req => { if (req.url().startsWith(`${origin}/`)) void req.continue(); else { errors.push(`External request blocked: ${req.url()}`); void req.abort(); } });
        const clickButton = async (text: string) => page.evaluate((label) => {
            const button = [...document.querySelectorAll("button")].find(item => item.textContent?.trim() === label);
            if (!button) throw new Error("Button missing: " + label);
            button.click();
        }, text);
        const submit = async (question: string) => { await page.type("textarea", question); await page.click('button[type="submit"]'); };
        await page.goto(origin);
        await page.waitForFunction(() => document.body.innerText.includes("AI analysis ready"));
        assert.equal(await page.evaluate('window.qa.calls.filter(call => call.url.startsWith("/api/market-price")).length'), 1, "follow-up component must not issue a duplicate quote lookup");
        const first = await page.evaluate('window.qa.calls.find(call => call.url === "/api/claude").body') as AIPayload;
        assert.equal(first.openPositions.length, 1);
        assert.equal(first.openPositions[0].symbolName, "LONG");
        assert.equal(first.openPositions[0].unrealizedPnL, null);
        assert.equal(first.portfolioSummary.totalPositionValue, null);
        assert.equal(first.closedTrades.length, 3);
        assert.equal(first.strategies[0].id, "s1");
        assert.equal(first.trades[0].appliedOpenRules?.[0].satisfied, true);
        assert((await page.evaluate(() => document.body.innerText)).includes("P/L unavailable"));
        // A quote refresh must not silently rebase the initial AI report.
        await page.evaluate('window.qa.quoteMode = "priced"; window.qa.intervals.at(-1)()');
        await page.waitForFunction('window.qa.calls.filter(call => call.url.startsWith("/api/market-price")).length === 2');
        assert.equal(await page.evaluate('window.qa.calls.filter(call => call.url === "/api/claude").length'), 1);
        await clickButton("Save report");
        await page.waitForFunction("window.qa.saves.length === 1");
        assert.deepEqual(await page.evaluate("window.qa.saved.aiContext"), first);

        // Change current account then reopen the saved report: its follow-up must
        // neither call market-price nor borrow the new trades/strategies.
        const beforeArchive = await page.evaluate("window.qa.calls.length");
        await page.evaluate(`window.qa.state.tradeRecords.listOfTrades = [{ id: "today", symbolName: "DIFFERENT", quantity: "999", isActiveTrade: true }];
            window.qa.state.strategies.strategies = [{ id: "new-plan" }]; window.qa.quoteMode = "priced"; window.qa.show("archive");`);
        await page.waitForSelector("textarea");
        assert.equal(await page.evaluate("window.qa.calls.length"), beforeArchive);
        await submit("Audit the saved strategy");
        await page.waitForFunction(() => document.body.innerText.includes("Follow-up answer"));
        let follow = await page.evaluate('window.qa.calls.filter(call => call.url === "/api/follow-up-claude").at(-1).body') as FollowUpPayload;
        assert.equal(follow.trades[0].id, "campaign");
        assert.equal(follow.strategies[0].id, "s1");
        assert.equal(follow.portfolioSummary.totalPositionValue, null);
        assert.equal(follow.capturedAt, first.capturedAt);
        await clickButton("Save changes");
        await page.waitForFunction("window.qa.saves.length === 2");
        assert.equal(await page.evaluate("window.qa.saved.moneyManagement.length"), 3);

        // Original archives with no aiContext remain usable and keep [] empty.
        await page.evaluate(`window.qa.show("quotes"); window.qa.saved = { moneyManagement: [{ type: "system", content: ["Legacy analysis"] }], instruments: [], timeManagement: null, openPositions: [], portfolioSummary: null };`);
        await page.waitForSelector("pre");
        await page.evaluate('window.qa.show("archive")');
        await page.waitForFunction(() => document.body.innerText.includes("Legacy analysis"));
        const legacyBefore = await page.evaluate("window.qa.calls.length") as number;
        await submit("Explain the old report");
        await page.waitForFunction(() => document.body.innerText.includes("Follow-up answer"));
        follow = await page.evaluate('window.qa.calls.filter(call => call.url === "/api/follow-up-claude").at(-1).body') as FollowUpPayload;
        assert.deepEqual(follow.openPositions, []);
        assert.deepEqual(follow.trades, []);
        assert.deepEqual(follow.strategies, []);
        assert.deepEqual(follow.closedTrades, []);
        assert.equal(await page.evaluate("window.qa.calls.length"), legacyBefore + 1);
        assert.match(follow.prevResponse, /Legacy analysis/);

        await page.evaluate('window.qa.followMode = "error"');
        await submit("Handle failure");
        await page.waitForFunction(() => document.body.innerText.includes("Injected follow-up failure"));
        assert.equal(await page.$eval('button[type="submit"]', button => (button as HTMLButtonElement).disabled), true);
        await page.evaluate('window.qa.followMode = "invalid"');
        await submit("Reject malformed answer");
        await page.waitForFunction(() => document.body.innerText.includes("unexpected response format"));

        // Real quote hook: 23 symbols, case-insensitive response, failed refresh
        // invalidation and stale request cancellation on a symbol-set change.
        await page.evaluate('window.qa.quoteMode = "priced"; window.qa.show("quotes")');
        await page.waitForFunction('Object.keys(window.qa.hookResult.prices).length === 23 && !window.qa.hookResult.loading');
        assert.equal(await page.evaluate("window.qa.hookResult.prices.S22"), 180);
        const hookCalls = await page.evaluate('window.qa.calls.filter(call => call.url.startsWith("/api/market-price")).slice(-2).map(call => new URL(call.url, location.origin).searchParams.get("symbols").split(",").length)');
        assert.deepEqual(hookCalls, [20, 3]);
        await page.evaluate('window.qa.quoteMode = "error"; window.qa.intervals.at(-1)()');
        await page.waitForFunction('window.qa.hookResult.error && !window.qa.hookResult.loading');
        assert.equal(await page.evaluate("window.qa.hookResult.prices.S22"), null);
        await page.evaluate('window.qa.quoteMode = "pending"; window.qa.symbols = ["OLD"]; window.qa.show("quotes")');
        await page.waitForFunction('typeof window.qa.releaseQuote === "function"');
        await page.evaluate('window.qa.quoteMode = "priced"; window.qa.symbols = ["NEW"]; window.qa.show("quotes")');
        await page.waitForFunction('window.qa.hookResult.prices.NEW === 180');
        await page.evaluate('window.qa.releaseQuote()');
        await page.waitForFunction('!window.qa.hookResult.loading');
        assert.deepEqual(await page.evaluate("window.qa.hookResult.prices"), { NEW: 180 });
        await page.evaluate('window.qa.symbols = []; window.qa.show("quotes")');
        await page.waitForFunction('Object.keys(window.qa.hookResult.prices).length === 0');
        assert.equal(await page.evaluate("window.qa.hookResult.lastUpdated"), null);
        // Initial provider failure retains local reports and permits retry with
        // the same context, without deleting a successful category follow-up.
        await page.evaluate('window.qa.state = JSON.parse(JSON.stringify(window.qa.seed)); window.qa.aiMode = "error"; window.qa.followMode = "success"; window.qa.quoteMode = "priced"; window.qa.generation++; window.qa.show("new")');
        await page.waitForFunction(() => document.body.innerText.includes("Injected AI failure"));
        assert((await page.evaluate(() => document.body.innerText)).includes("percentage"));
        await submit("Keep this conversation");
        await page.waitForFunction(() => document.body.innerText.includes("Follow-up answer"));
        await page.evaluate('window.qa.aiMode = "success"');
        await clickButton("Retry AI analysis");
        await page.waitForFunction(() => document.body.innerText.includes("AI analysis ready"));
        assert((await page.evaluate(() => document.body.innerText)).includes("Keep this conversation"));
        assert((await page.evaluate(() => document.body.innerText)).includes("Follow-up answer"));

        // Switch categories while a follow-up is pending; answer must append to
        // the category captured at submission rather than the newly selected one.
        await page.evaluate('window.qa.followMode = "pending"');
        await submit("Category-specific question");
        await page.waitForFunction('typeof window.qa.releaseFollow === "function"');
        await page.click('[role="combobox"]');
        await page.waitForSelector('[role="option"]');
        await page.evaluate(() => ([...document.querySelectorAll('[role="option"]')].find(option => option.textContent?.includes("Instruments")) as HTMLElement).click());
        await page.waitForFunction(() => document.body.innerText.includes("most successful positions"));
        await page.evaluate('window.qa.releaseFollow()');
        assert(!(await page.evaluate(() => document.body.innerText)).includes("Category-specific question"));
        await page.click('[role="combobox"]');
        await page.waitForSelector('[role="option"]');
        await page.evaluate(() => ([...document.querySelectorAll('[role="option"]')].find(option => option.textContent?.includes("Money management")) as HTMLElement).click());
        await page.waitForFunction(() => [...document.querySelectorAll("p")].filter(item => item.textContent === "Follow-up answer").length === 2);
        assert((await page.evaluate(() => document.body.innerText)).includes("Category-specific question"));
        assert.deepEqual(errors, []);
        console.log("Offline report UI assertions passed: generate/save/archive/follow-up/legacy/failures/quote batching and races");
    } finally {
        if (browser) await browser.close();
        await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
