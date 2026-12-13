import assert from "node:assert/strict";
import { createServer } from "node:http";
import path from "node:path";
import { build } from "esbuild";
import puppeteer from "puppeteer-core";

// Bundle the real form, calendar and UI primitives with in-memory action/store
// doubles. No Next server, database module, market service or AI API is loaded.
async function run() {
    const bundle = await build({
        stdin: {
            resolveDir: path.resolve(__dirname),
            loader: "tsx",
            contents: `
                import React from "react";
                import { createRoot } from "react-dom/client";
                import AddCapitalDialog from "./AddCapitalDialog";
                import MonthView from "../calendar/MonthView";
                import YearView from "../calendar/YearView";
                const trade = { id: "closed", symbolName: "ZERO", positionType: "buy",
                    openDate: "2026-01-02", openTime: "09:30", closeDate: "2026-01-05",
                    closeTime: "16:00", isActiveTrade: false, result: "0", quantity: "1", rating: 0 };
                window.qa = { calls: [], actions: [], errors: [], mode: "success",
                    state: { calendar: { monthView: { month: 0, year: 2026 }, yearView: 2026, isDialogOpen: {} },
                        tradeRecords: { listOfTrades: [trade], monthViewSummary: { "05-01-2026": 0 },
                            yearViewSummary: { "1-2026": 0 }, tradeDetailsForEachDay: {} } } };
                const root = createRoot(document.getElementById("root"));
                window.qa.show = (view) => root.render(view === "month" ? <MonthView /> :
                    view === "year" ? <YearView /> : <AddCapitalDialog />);
                window.qa.show("capital");
            `,
        },
        bundle: true,
        write: false,
        platform: "browser",
        jsx: "automatic",
        define: { "process.env.NODE_ENV": '"test"' },
        plugins: [{
            name: "isolated-calendar-statistics",
            setup(builder) {
                const mocks: Record<string, string> = {
                    "@/server/actions/user": `export async function addCapitalOrUpdate(value) {
                        window.qa.calls.push(value);
                        if (window.qa.mode === "reject") throw new Error("Injected save failure");
                        if (window.qa.mode === "error") return { error: true };
                        if (window.qa.mode === "pending") await new Promise(resolve => window.qa.resolve = resolve);
                    }`,
                    "@/server/actions/journal": "export async function getJournalDates() { return []; }",
                    "@/redux/store": `export const useAppDispatch = () => action => window.qa.actions.push(action);
                        export const useAppSelector = selector => selector(window.qa.state);`,
                    "../trade-dialog": "export const TradeDialog = () => null;",
                    "next/link": `import React from "react"; export default function Link(props) { return React.createElement("a", props); }`,
                    sonner: `export const toast = { success() {}, error(message) { window.qa.errors.push(message); } };`,
                };
                builder.onResolve({ filter: /^(?:@\/server\/actions\/|@\/redux\/store$|\.\.\/trade-dialog$|next\/link$|sonner$)/ }, args => {
                    if (!(args.path in mocks)) throw new Error(`Unexpected service import: ${args.path}`);
                    return { path: args.path, namespace: "qa-mock" };
                });
                builder.onLoad({ filter: /.*/, namespace: "qa-mock" }, args => ({
                    contents: mocks[args.path], loader: "js", resolveDir: path.resolve(__dirname),
                }));
            },
        }],
    });
    const server = createServer((request, response) => {
        response.setHeader("Content-Type", request.url === "/bundle.js" ? "application/javascript" : "text/html");
        response.end(request.url === "/bundle.js" ? bundle.outputFiles[0].text :
            '<!doctype html><html><body><div id="root"></div><script src="/bundle.js"></script></body></html>');
    });
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    assert(address && typeof address !== "string");
    let browser: Awaited<ReturnType<typeof puppeteer.launch>> | undefined;
    try {
        browser = await puppeteer.launch({
            executablePath: process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
            headless: true,
        });
        const page = await browser.newPage();
        page.setDefaultTimeout(5000);
        const browserErrors: string[] = [];
        page.on("pageerror", error => { browserErrors.push(String(error)); console.error(error); });
        const origin = `http://127.0.0.1:${address.port}`;
        await page.setRequestInterception(true);
        page.on("request", request => {
            if (request.url().startsWith(`${origin}/`)) void request.continue();
            else void request.abort();
        });
        await page.goto(origin);
        await page.waitForSelector("button");
        await page.click("button");
        await page.waitForSelector("#capital");
        await page.click('button[type="submit"]');
        await page.waitForFunction(() => document.body.innerText.includes("Deposit is required."));
        assert.equal(await page.evaluate("window.qa.calls.length"), 0);
        await page.type("#capital", "10000");
        await page.click('button[type="submit"]');
        await page.waitForFunction("window.qa.calls.length === 1", { timeout: 3000 });
        await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
        assert.deepEqual(await page.evaluate("window.qa.calls"), ["10000"]);
        assert.deepEqual(await page.evaluate("window.qa.actions[0]"), {
            type: "statistics/changeLocalCapital", payload: "10000",
        });

        for (const mode of ["error", "reject"]) {
            await page.evaluate(`window.qa.mode = ${JSON.stringify(mode)}`);
            if (!await page.$('[role="dialog"]')) {
                await page.click("button");
                await page.waitForSelector("#capital");
            }
            const previousErrors = await page.evaluate("window.qa.errors.length") as number;
            await page.click('button[type="submit"]');
            await page.waitForFunction(`window.qa.errors.length === ${previousErrors + 1}`, { timeout: 3000 });
            assert(await page.$('[role="dialog"]'), "save failure keeps the form open");
            assert.equal(await page.evaluate("window.qa.actions.length"), 1, "save failure does not change local capital");
        }
        await page.evaluate('window.qa.mode = "pending"');
        await page.click('button[type="submit"]');
        await page.waitForFunction(() => document.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled);
        await page.click('button[type="submit"]');
        assert.equal(await page.evaluate("window.qa.calls.length"), 4);
        await page.evaluate("window.qa.resolve()");
        await page.waitForFunction(() => !document.querySelector('[role="dialog"]'));
        assert.equal(await page.evaluate("window.qa.actions.length"), 2);

        await page.evaluate('window.qa.show("month")');
        await page.waitForSelector('button[aria-label^="Friday, January 2, 2026"]');
        const openingDay = await page.$eval('button[aria-label^="Friday, January 2, 2026"]', el => el.textContent);
        assert(openingDay?.includes("Open lot"), "closed trades keep their opening-day marker");
        assert(openingDay?.includes("1"), "opening-day count agrees with the event list");
        await page.evaluate('window.qa.show("year")');
        await page.waitForSelector('button[aria-label^="Open Jan 2026"]');
        const january = await page.$eval('button[aria-label^="Open Jan 2026"]', el => ({
            label: el.getAttribute("aria-label"), arrows: el.querySelectorAll("svg").length,
        }));
        assert(january.label?.includes("realized P&L zero"), "a zero-P&L month has a recorded summary");
        assert.equal(january.arrows, 0, "break-even is not displayed as an upward trend");
        assert.deepEqual(browserErrors, [], "the isolated UI has no unhandled browser errors");
        console.log("Calendar/Statistics isolated browser assertions passed");
    } finally {
        await browser?.close();
        await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
