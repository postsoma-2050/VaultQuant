import assert from "node:assert/strict";
import { createServer } from "node:http";
import path from "node:path";
import { build } from "esbuild";
import puppeteer from "puppeteer-core";

// Render the real statistics page and charts. Services are replaced before
// bundling; no Next server, environment file, database or remote API is loaded.
async function run() {
    const bundle = await build({
        stdin: {
            resolveDir: path.resolve(__dirname), loader: "tsx",
            contents: `
                import React from "react";
                import { createRoot } from "react-dom/client";
                import Page from "../../app/private/statistics/page";
                const base = { notes: undefined, symbolName: "TEST", positionType: "buy",
                    openDate: "2026-01-01", openTime: "09:00", isActiveTrade: false, rating: 0 };
                const event = (id, date, result, quantityChange = -1,
                    eventType = quantityChange > 0 ? "add" : "reduce") => ({
                    id, date, time: "10:00", result, quantityChange,
                    eventType,
                });
                const trades = [
                    { ...base, id: "closed", closeDate: "2026-03-15", closeTime: "10:00", result: "999",
                        closeEvents: [event("jan", "2026-01-05", -100),
                            event("edge", "2026-02-28", -50), event("mar", "2026-03-15", 200, -1, "close")] },
                    { ...base, id: "open", isActiveTrade: true, quantity: "1", entryPrice: "100",
                        closeEvents: [event("add", "2026-03-01", 500, 1),
                            event("partial", "2026-03-20", -30), event("unknown", "2026-03-21", undefined)] },
                    { ...base, id: "zero", closeDate: "2026-03-25", result: "0" },
                    { ...base, id: "unknown-legacy", closeDate: "2026-03-26" },
                    { ...base, id: "old", closeDate: "2025-11-01", result: "40" },
                ];
                window.qa = { state: { tradeRecords: { listOfTrades: trades },
                    history: { filteredTrades: null }, statistics: { capital: "1000" } } };
                const root = createRoot(document.getElementById("root"));
                window.qa.render = () => root.render(<Page />);
                window.qa.render();
            `,
        },
        bundle: true, write: false, platform: "browser", jsx: "automatic",
        define: { "process.env.NODE_ENV": '"test"' },
        plugins: [{ name: "statistics-isolation", setup(builder) {
            const mocks: Record<string, string> = {
                "@/redux/store": "export const useAppSelector = selector => selector(window.qa.state); export const useAppDispatch = () => () => {};",
                "@/server/actions/user": "export async function getCapital() { return undefined; } export async function addCapitalOrUpdate() { throw new Error('Unexpected write'); }",
                "@/hooks/useMarketPrices": "export const useMarketPrices = () => ({ prices: {}, loading: false, lastUpdated: null, error: 'isolated' });",
            };
            builder.onResolve({ filter: /^(?:@\/server\/|@\/db(?:\/|$)|@\/redux\/store$|@\/hooks\/useMarketPrices$|@anthropic-ai\/|@libsql\/|drizzle-orm)/ }, args => {
                if (!(args.path in mocks)) throw new Error(`Unexpected service import: ${args.path}`);
                return { path: args.path, namespace: "isolated" };
            });
            builder.onLoad({ filter: /.*/, namespace: "isolated" }, args => ({ contents: mocks[args.path], loader: "js" }));
        } }],
        metafile: true,
    });
    assert(!Object.keys(bundle.metafile!.inputs).some(file => /(?:src\/server\/|src\/db\/|@anthropic-ai|@libsql)/.test(file) && !file.startsWith("isolated:")));
    const server = createServer((request, response) => {
        response.setHeader("Content-Type", request.url === "/bundle.js" ? "application/javascript" : "text/html");
        response.end(request.url === "/bundle.js" ? bundle.outputFiles[0].text :
            '<!doctype html><html><head><style>.recharts-responsive-container{width:100%!important;height:300px!important}</style></head><body><div id="root"></div><script src="/bundle.js"></script></body></html>');
    });
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    let browser: Awaited<ReturnType<typeof puppeteer.launch>> | undefined;
    try {
        const address = server.address();
        assert(address && typeof address !== "string");
        const origin = `http://127.0.0.1:${address.port}`;
        browser = await puppeteer.launch({
            executablePath: process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
            headless: true,
        });
        const page = await browser.newPage();
        page.setDefaultTimeout(5000);
        await page.emulateTimezone("America/New_York");
        await page.setViewport({ width: 1440, height: 1000 });
        await page.evaluateOnNewDocument(`(() => {
            const OriginalDate = Date;
            const frozen = new OriginalDate(2026, 2, 31, 12).getTime();
            class FixedDate extends OriginalDate {
                constructor(...args) {
                    if (args.length) super(...args);
                    else super(frozen);
                }
                static now() { return frozen; }
            }
            window.Date = FixedDate;
        })()`);
        const errors: string[] = [];
        const externalRequests: string[] = [];
        page.on("pageerror", error => errors.push(String(error)));
        await page.setRequestInterception(true);
        page.on("request", request => {
            if (request.url().startsWith(`${origin}/`)) void request.continue();
            else { externalRequests.push(request.url()); void request.abort(); }
        });
        await page.goto(origin);
        assert.equal(await page.evaluate(() => new Date().getFullYear()), 2026);
        assert.equal(await page.evaluate(() => new Date().getMonth()), 2, "the isolated browser uses the frozen March clock");
        await page.waitForFunction(() => document.body.innerText.includes("Realized P&L"));

        const click = async (label: string) => {
            await page.evaluate(text => {
                const button = Array.from(document.querySelectorAll("button")).find(el => el.textContent?.trim() === text);
                if (!button) throw new Error(`Missing button: ${text}`);
                button.click();
            }, label);
            await page.waitForFunction(text => Array.from(document.querySelectorAll("button"))
                .some(el => el.textContent?.trim() === text && el.getAttribute("aria-pressed") === "true"), {}, label);
        };
        const body = () => page.evaluate(() => document.body.innerText.replace(/\s+/g, " "));
        assert.match(await body(), /Realized P&L \+\$60\.00\s*Exit events 6/);
        const assertSummaryEventLabels = async (count: number) => {
            const text = await body();
            assert(text.includes(`(${count} exit events)`));
            for (const label of ["All exit events", "Long exit events", "Short exit events",
                "Partial and final exits count as separate exit events.",
                "Average hold duration per exit event", "Consecutive exit events"]) {
                assert(text.includes(label), `Missing Summary event label: ${label}`);
            }
            const summary = text.slice(text.indexOf("Scope "));
            assert(!/Closed trades|All positions|Buy positions|Sell positions|\(\d+ trades\)|Buy transactions|Sell transactions/.test(summary), summary);
        };
        await assertSummaryEventLabels(6);
        assert.match(await body(), /Max DD: -14\.4%/); // 1040 peak -> 890 trough
        await page.waitForSelector(".recharts-area path");
        const hoverFirstEvent = async () => {
            const grid = await page.$(".recharts-cartesian-grid");
            const bounds = await grid?.boundingBox();
            assert(bounds);
            await page.mouse.move(bounds.x + 1, bounds.y + bounds.height / 2);
            await page.waitForFunction(() => document.querySelector(".recharts-tooltip-wrapper")?.textContent?.includes("Exit event P&L (TEST)"));
            return page.$eval(".recharts-tooltip-wrapper", el => el.textContent || "");
        };
        const tooltip = await hoverFirstEvent();
        assert(tooltip.includes("Nov 1, 25") && tooltip.includes("+$40.00") && tooltip.includes("$1,040"),
            "the chart tooltip matches the opening event's date, PnL and capital");

        for (const [period, label, pnl, count] of [
            ["1M", "Last 1 month", "120", 4], ["3M", "Last 3 months", "20", 5],
            ["6M", "Last 6 months", "60", 6], ["YTD", "Year to date", "20", 5],
            ["All", "All time", "60", 6],
        ] as const) {
            await click("Summary");
            await click(period);
            const summaryText = await body();
            assert(summaryText.replace(/\s/g, "").includes(`RealizedP&L+$${pnl}.00Exitevents${count}`), `${period}: ${summaryText}`);
            await assertSummaryEventLabels(count);
            if (period === "1M") {
                assert.match(await body(), /Max DD: -5\.0%/);
                const first = await hoverFirstEvent();
                assert(first.includes("Feb 28, 26") && first.includes("-$50.00") && first.includes("$950"),
                    "the month-end event remains the first in-range chart point");
            }
            await click("Details");
            const details = await body();
            assert(details.replace(/\s/g, "").includes(`RealizedP&L·${label.replace(/\s/g, "")}·${count}exitevents`), `${period}: ${details}`);
            assert(details.includes(`+$${pnl}.00`), `${period}: net P&L is visible`);
            for (const text of ["Total gains", "Total losses", "Net realized P&L",
                "Profit and loss by instrument", "Largest individual exits", "Profit and loss by weekday", "TEST"]) {
                assert(details.includes(text), `Missing Details event label: ${text}`);
            }
            assert(!details.includes("No realized exits in this period"));
        }

        await page.evaluate("window.qa.state.statistics.capital = undefined; window.qa.render()");
        await page.waitForFunction(() => !document.body.innerText.includes("Account change"));
        assert(!(await body()).includes("No realized exits in this period"), "Details survives missing capital");
        await page.evaluate("window.qa.state.history.filteredTrades = []; window.qa.render()");
        await page.waitForFunction(() => document.body.innerText.includes("No realized exits in this period"));
        assert.match(await body(), /0 exit events/);
        await click("Summary");
        assert((await body()).includes("No exit events recorded in this timeframe"));
        await assertSummaryEventLabels(0);
        assert.deepEqual(errors, []);
        assert.deepEqual(externalRequests, [], "all traffic stays within the isolated local fixture");
        console.log("Statistics isolated page assertions passed (all five ranges, both tabs, exit event labels, empty scope, missing capital, drawdown)");
    } finally {
        await browser?.close();
        await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
