import Anthropic from "@anthropic-ai/sdk";
import { NextRequest, NextResponse } from "next/server";
import { validMarketPrice } from "@/features/ai/buildAIContext";
import {
    matchLocalAliases,
    mergeAndRankSuggestions,
    needsAISuggestion,
    normalizeYahooTicker,
    parseAISymbolResponse,
    type SymbolSuggestion,
} from "@/features/symbols/symbolSuggest";

const SUGGEST_CACHE_TTL_MS = 5 * 60_000;
const PRICE_CACHE_TTL_MS = 60_000;

const suggestCache = new Map<
    string,
    { suggestions: SymbolSuggestion[]; usedAI: boolean; aiAvailable: boolean; cachedAt: number }
>();
const chartPriceCache = new Map<string, { price: number | null; fetchedAt: number }>();

type RawCandidate = Omit<SymbolSuggestion, "price" | "verified">;

async function fetchYahooAutocomplete(query: string): Promise<RawCandidate[]> {
    const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(query)}&quotesCount=6&newsCount=0&enableFuzzyQuery=true`;
    try {
        const res = await fetch(url, {
            headers: {
                "User-Agent": "Mozilla/5.0",
                Accept: "application/json",
            },
            signal: AbortSignal.timeout(3000),
        });
        if (!res.ok) return [];
        const json = (await res.json()) as {
            quotes?: Array<{
                symbol?: string;
                shortname?: string;
                longname?: string;
                quoteType?: string;
            }>;
        };
        const out: RawCandidate[] = [];
        for (const quote of json.quotes ?? []) {
            if (!quote.symbol) continue;
            const qt = (quote.quoteType || "").toUpperCase();
            if (qt && !["EQUITY", "ETF", "CRYPTOCURRENCY", "FUTURE", "INDEX", "CURRENCY", "MUTUALFUND"].includes(qt)) {
                continue;
            }
            const assetType =
                qt === "CRYPTOCURRENCY"
                    ? "Crypto"
                    : qt === "ETF"
                    ? "ETF"
                    : qt === "FUTURE"
                    ? "Futures"
                    : qt === "INDEX"
                    ? "Index"
                    : qt === "CURRENCY"
                    ? "FX"
                    : "Stock";
            out.push({
                symbol: normalizeYahooTicker(quote.symbol),
                name: quote.shortname || quote.longname || quote.symbol,
                assetType,
                source: "yahoo",
            });
        }
        return out;
    } catch {
        return [];
    }
}

async function verifyYahooPrice(symbol: string): Promise<number | null> {
    const canonical = normalizeYahooTicker(symbol);
    if (!canonical) return null;
    const cached = chartPriceCache.get(canonical);
    if (cached && Date.now() - cached.fetchedAt < PRICE_CACHE_TTL_MS) {
        return cached.price;
    }

    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(canonical)}?interval=1m&range=1d`;
    try {
        const res = await fetch(url, {
            headers: {
                "User-Agent": "Mozilla/5.0",
                Accept: "application/json",
            },
            signal: AbortSignal.timeout(3500),
        });
        if (!res.ok) {
            chartPriceCache.set(canonical, { price: null, fetchedAt: Date.now() });
            return null;
        }
        const json = await res.json();
        const price = validMarketPrice(json?.chart?.result?.[0]?.meta?.regularMarketPrice);
        chartPriceCache.set(canonical, { price, fetchedAt: Date.now() });
        return price;
    } catch {
        return null;
    }
}

const SYMBOL_AI_SYSTEM = `Map a trader's query (Chinese/English name, slang, typo, asset) to 1-3 valid Yahoo Finance tickers.
Format: US stocks uppercase (AAPL, PDD, PLTR); crypto MUST have -USD (BTC-USD, SOL-USD); HK stocks 4 digits+.HK (0700.HK); futures =F (GC=F); indices ^ (^GSPC).
Return JSON ONLY: {"suggestions":[{"symbol":"TICKER","name":"Name","assetType":"Stock"|"Crypto"|"ETF"|"Futures"|"Index"|"FX"}]}`;

async function fetchAISymbolSuggestions(query: string): Promise<RawCandidate[]> {
    const apiKey = process.env.AI_API_KEY || process.env.CLAUDE_API_KEY;
    if (!apiKey) return [];

    const model = process.env.AI_MODEL || "claude-3-7-sonnet-20250219";
    const baseURL = process.env.AI_BASE_URL;
    const userMessage = `Query: "${query}"`;

    try {
        let text = "";
        if (baseURL) {
            const response = await fetch(`${baseURL.replace(/\/$/, "")}/chat/completions`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${apiKey}`,
                },
                body: JSON.stringify({
                    model,
                    messages: [
                        { role: "system", content: SYMBOL_AI_SYSTEM },
                        { role: "user", content: userMessage },
                    ],
                    temperature: 0.1,
                    max_tokens: 240,
                }),
                signal: AbortSignal.timeout(20_000),
            });
            if (!response.ok) return [];
            const body = await response.json();
            text = body.choices?.[0]?.message?.content ?? "";
        } else {
            const client = new Anthropic({ apiKey });
            const response = await client.messages.create(
                {
                    model,
                    max_tokens: 240,
                    temperature: 0.1,
                    system: SYMBOL_AI_SYSTEM,
                    messages: [{ role: "user", content: userMessage }],
                },
                { signal: AbortSignal.timeout(20_000) }
            );
            text = response.content
                .filter((block) => block.type === "text")
                .map((block) => block.text)
                .join("\n");
        }
        if (!text.trim()) return [];
        return parseAISymbolResponse(text);
    } catch {
        return [];
    }
}

export async function GET(req: NextRequest) {
    const query = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 80);
    const mode = req.nextUrl.searchParams.get("mode") === "ai" ? "ai" : "auto";
    const aiAvailable = Boolean(process.env.AI_API_KEY || process.env.CLAUDE_API_KEY);

    if (!query) {
        return NextResponse.json({ query: "", suggestions: [], usedAI: false, aiAvailable });
    }

    const cacheKey = `${mode}:${query.toLowerCase()}`;
    const cached = suggestCache.get(cacheKey);
    if (cached && Date.now() - cached.cachedAt < SUGGEST_CACHE_TTL_MS) {
        return NextResponse.json({
            query,
            suggestions: cached.suggestions,
            usedAI: cached.usedAI,
            aiAvailable: cached.aiAvailable,
        });
    }

    const aliasCandidates = matchLocalAliases(query);
    const hasNonAscii = /[^\x00-\x7F]/.test(query);
    const shouldPrefetchAI =
        aiAvailable &&
        (mode === "ai" || (hasNonAscii && aliasCandidates.length === 0 && query.length >= 2));

    let usedAI = false;
    let yahooCandidates: RawCandidate[] = [];
    let aiCandidates: RawCandidate[] = [];

    if (shouldPrefetchAI) {
        usedAI = true;
        [yahooCandidates, aiCandidates] = await Promise.all([
            fetchYahooAutocomplete(query),
            fetchAISymbolSuggestions(query),
        ]);
    } else {
        yahooCandidates = await fetchYahooAutocomplete(query);
        const directCount = new Set([...aliasCandidates, ...yahooCandidates].map((c) => c.symbol)).size;
        if (needsAISuggestion(query, directCount, false) && aiAvailable) {
            usedAI = true;
            aiCandidates = await fetchAISymbolSuggestions(query);
        }
    }

    // Put alias + AI matches before noisy fuzzy Yahoo derivatives so AI hits aren't clipped at 6
    const orderedCandidates = [...aliasCandidates, ...aiCandidates, ...yahooCandidates];

    const combinedMap = new Map<string, RawCandidate>();
    for (const c of orderedCandidates) {
        if (!combinedMap.has(c.symbol)) combinedMap.set(c.symbol, c);
        if (combinedMap.size >= 6) break;
    }

    const uniqueCandidates = Array.from(combinedMap.values());
    const verified: SymbolSuggestion[] = await Promise.all(
        uniqueCandidates.map(async (item) => {
            const price = await verifyYahooPrice(item.symbol);
            return {
                ...item,
                price,
                verified: price !== null,
            };
        })
    );

    const suggestions = mergeAndRankSuggestions(query, verified);
    if (suggestions.length > 0 || !usedAI) {
        suggestCache.set(cacheKey, {
            suggestions,
            usedAI,
            aiAvailable,
            cachedAt: Date.now(),
        });
    }

    return NextResponse.json(
        { query, suggestions, usedAI, aiAvailable },
        {
            headers: {
                "Cache-Control": "private, max-age=30",
            },
        }
    );
}
