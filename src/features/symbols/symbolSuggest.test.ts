import assert from "node:assert/strict";
import { test } from "node:test";
import {
    matchLocalAliases,
    mergeAndRankSuggestions,
    needsAISuggestion,
    normalizeYahooTicker,
    parseAISymbolResponse,
} from "./symbolSuggest";

test("normalizeYahooTicker formats bare crypto and preserves stocks/HK/futures", () => {
    assert.equal(normalizeYahooTicker("btc"), "BTC-USD");
    assert.equal(normalizeYahooTicker(" eth "), "ETH-USD");
    assert.equal(normalizeYahooTicker("btc-usd"), "BTC-USD");
    assert.equal(normalizeYahooTicker("aapl"), "AAPL");
    assert.equal(normalizeYahooTicker("0700.hk"), "0700.HK");
    assert.equal(normalizeYahooTicker("gc=f"), "GC=F");
    assert.equal(normalizeYahooTicker("^gspc"), "^GSPC");
});

test("matchLocalAliases resolves bilingual Chinese and English queries", () => {
    const btc = matchLocalAliases("比特币");
    assert.equal(btc[0]?.symbol, "BTC-USD");
    const nvda = matchLocalAliases("英伟达");
    assert.equal(nvda[0]?.symbol, "NVDA");
    const tencent = matchLocalAliases("腾讯");
    assert.equal(tencent[0]?.symbol, "0700.HK");
    const gold = matchLocalAliases("黄金");
    assert.equal(gold[0]?.symbol, "GC=F");
});

test("needsAISuggestion triggers cleanly on unresolved or forced queries", () => {
    assert.equal(needsAISuggestion("a", 0, false), false);
    assert.equal(needsAISuggestion("比特币", 1, false), false);
    assert.equal(needsAISuggestion("拼多多", 0, false), true);
    assert.equal(needsAISuggestion("palantr", 0, false), true);
    assert.equal(needsAISuggestion("AAPL", 3, true), true);
});

test("parseAISymbolResponse validates fenced JSON and normalizes tickers", () => {
    const parsed = parseAISymbolResponse(
        '```json\n{"suggestions":[{"symbol":"sol","name":"Solana","assetType":"Crypto"},{"symbol":"PDD","name":"PDD Holdings"}]}\n```'
    );
    assert.equal(parsed[0].symbol, "SOL-USD");
    assert.equal(parsed[0].source, "ai");
    assert.equal(parsed[1].symbol, "PDD");
    assert.equal(parsed[1].assetType, "Equity");
});

test("mergeAndRankSuggestions deduplicates and prefers verified live quotes", () => {
    const ranked = mergeAndRankSuggestions("btc", [
        { symbol: "BTC-USD", name: "Bitcoin AI", assetType: "Crypto", price: null, verified: false, source: "ai" },
        { symbol: "BTC-USD", name: "Bitcoin USD", assetType: "Crypto", price: 95000, verified: true, source: "alias" },
        { symbol: "BCH-USD", name: "Bitcoin Cash", assetType: "Crypto", price: 420, verified: true, source: "yahoo" },
        { symbol: "FAKE", name: "Invalid", assetType: "Stock", price: null, verified: false, source: "ai" },
    ]);
    assert.equal(ranked.length, 3);
    assert.equal(ranked[0].symbol, "BTC-USD");
    assert.equal(ranked[0].verified, true);
    assert.equal(ranked[0].price, 95000);
    assert.equal(ranked[2].symbol, "FAKE");
    assert.equal(ranked[2].verified, false);
});
