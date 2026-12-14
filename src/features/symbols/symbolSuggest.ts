import { z } from "zod";
import { parseAIJson } from "@/features/ai/provider";

export type SymbolSuggestionSource = "alias" | "yahoo" | "ai";

export type SymbolSuggestion = {
    symbol: string;
    name: string;
    assetType: string;
    price: number | null;
    verified: boolean;
    source: SymbolSuggestionSource;
};

const COMMON_CRYPTO_BASES = new Set([
    "BTC",
    "ETH",
    "SOL",
    "BNB",
    "XRP",
    "DOGE",
    "ADA",
    "AVAX",
    "MATIC",
    "DOT",
    "LINK",
    "LTC",
    "BCH",
    "ATOM",
    "UNI",
    "NEAR",
    "APT",
    "ARB",
    "OP",
    "SUI",
    "TON",
    "PEPE",
    "SHIB",
    "CRO",
    "CRV",
    "OKB",
    "AAVE",
    "FIL",
]);

/**
 * Normalize raw ticker text into VaultQuant's canonical Yahoo Finance format.
 * Bare crypto symbols (e.g. BTC -> BTC-USD) gain -USD; symbols with suffixes
 * (.HK, -USD, =F, ^GSPC) pass through in uppercase.
 */
export function normalizeYahooTicker(raw: string): string {
    const cleaned = raw.trim().toUpperCase().replace(/\s+/g, "");
    if (!cleaned) return "";
    if (COMMON_CRYPTO_BASES.has(cleaned)) {
        return `${cleaned}-USD`;
    }
    return cleaned;
}

type AliasEntry = {
    symbol: string;
    name: string;
    assetType: string;
    keywords: string[];
};

const LOCAL_ALIASES: AliasEntry[] = [
    { symbol: "BTC-USD", name: "Bitcoin USD", assetType: "Crypto", keywords: ["比特币", "比特幣", "大饼", "bitcoin", "btc"] },
    { symbol: "ETH-USD", name: "Ethereum USD", assetType: "Crypto", keywords: ["以太坊", "以太", "ethereum", "eth"] },
    { symbol: "SOL-USD", name: "Solana USD", assetType: "Crypto", keywords: ["索拉纳", "solana", "sol"] },
    { symbol: "DOGE-USD", name: "Dogecoin USD", assetType: "Crypto", keywords: ["狗狗币", "狗狗幣", "dogecoin", "doge"] },
    { symbol: "XRP-USD", name: "XRP USD", assetType: "Crypto", keywords: ["瑞波币", "瑞波幣", "ripple", "xrp"] },
    { symbol: "ADA-USD", name: "Cardano USD", assetType: "Crypto", keywords: ["艾达币", "艾達幣", "cardano", "ada"] },
    { symbol: "BNB-USD", name: "BNB USD", assetType: "Crypto", keywords: ["币安币", "幣安幣", "binance coin", "bnb"] },
    { symbol: "AVAX-USD", name: "Avalanche USD", assetType: "Crypto", keywords: ["雪崩", "avalanche", "avax"] },
    { symbol: "LINK-USD", name: "Chainlink USD", assetType: "Crypto", keywords: ["chainlink", "link"] },
    { symbol: "SUI-USD", name: "Sui USD", assetType: "Crypto", keywords: ["sui"] },
    { symbol: "AAPL", name: "Apple Inc.", assetType: "Stock", keywords: ["苹果", "蘋果", "apple"] },
    { symbol: "NVDA", name: "NVIDIA Corp.", assetType: "Stock", keywords: ["英伟达", "輝達", "nvidia"] },
    { symbol: "TSLA", name: "Tesla, Inc.", assetType: "Stock", keywords: ["特斯拉", "tesla"] },
    { symbol: "MSFT", name: "Microsoft Corp.", assetType: "Stock", keywords: ["微软", "微軟", "microsoft"] },
    { symbol: "GOOGL", name: "Alphabet Inc.", assetType: "Stock", keywords: ["谷歌", "字母表", "google", "alphabet"] },
    { symbol: "AMZN", name: "Amazon.com, Inc.", assetType: "Stock", keywords: ["亚马逊", "亞馬遜", "amazon"] },
    { symbol: "META", name: "Meta Platforms, Inc.", assetType: "Stock", keywords: ["脸书", "臉書", "meta", "facebook"] },
    { symbol: "AMD", name: "Advanced Micro Devices", assetType: "Stock", keywords: ["超威", "超微", "amd"] },
    { symbol: "TSM", name: "Taiwan Semiconductor", assetType: "Stock", keywords: ["台积电", "台積電", "tsmc"] },
    { symbol: "BABA", name: "Alibaba Group", assetType: "Stock", keywords: ["阿里", "阿里巴巴", "alibaba"] },
    { symbol: "0700.HK", name: "Tencent Holdings", assetType: "Stock", keywords: ["腾讯", "騰訊", "tencent"] },
    { symbol: "9988.HK", name: "Alibaba Group (HK)", assetType: "Stock", keywords: ["阿里港股", "腾讯港股"] },
    { symbol: "1810.HK", name: "Xiaomi Corp.", assetType: "Stock", keywords: ["小米", "xiaomi"] },
    { symbol: "3690.HK", name: "Meituan", assetType: "Stock", keywords: ["美团", "美團", "meituan"] },
    { symbol: "PDD", name: "PDD Holdings", assetType: "Stock", keywords: ["pinduoduo"] },
    { symbol: "NFLX", name: "Netflix, Inc.", assetType: "Stock", keywords: ["奈飞", "網飛", "netflix"] },
    { symbol: "COIN", name: "Coinbase Global", assetType: "Stock", keywords: ["coinbase"] },
    { symbol: "MSTR", name: "Strategy Inc (MicroStrategy)", assetType: "Stock", keywords: ["microstrategy"] },
    { symbol: "BRK-B", name: "Berkshire Hathaway B", assetType: "Stock", keywords: ["伯克希尔", "巴菲特", "berkshire"] },
    { symbol: "SPY", name: "SPDR S&P 500 ETF", assetType: "ETF", keywords: ["标普", "標普", "sp500", "s&p 500", "标普500"] },
    { symbol: "QQQ", name: "Invesco QQQ Trust", assetType: "ETF", keywords: ["纳指", "納指", "nasdaq 100", "nasdaq100"] },
    { symbol: "VOO", name: "Vanguard S&P 500 ETF", assetType: "ETF", keywords: ["先锋标普", "voo"] },
    { symbol: "TLT", name: "iShares 20+ Year Treasury ETF", assetType: "ETF", keywords: ["美债", "二十年美债", "treasury etf"] },
    { symbol: "GLD", name: "SPDR Gold Shares", assetType: "ETF", keywords: ["黄金etf", "黃金etf", "gold etf"] },
    { symbol: "GC=F", name: "Gold Futures", assetType: "Futures", keywords: ["黄金", "黃金", "现货黄金", "黄金期货", "gold"] },
    { symbol: "SI=F", name: "Silver Futures", assetType: "Futures", keywords: ["白银", "白銀", "silver"] },
    { symbol: "CL=F", name: "Crude Oil Futures", assetType: "Futures", keywords: ["原油", "石油", "crude oil", "wti"] },
    { symbol: "^GSPC", name: "S&P 500 Index", assetType: "Index", keywords: ["标普指数", "s&p index"] },
    { symbol: "^IXIC", name: "NASDAQ Composite", assetType: "Index", keywords: ["纳斯达克指数"] },
    { symbol: "EURUSD=X", name: "EUR / USD", assetType: "FX", keywords: ["欧元美元", "歐元美元", "eurusd", "eur/usd"] },
];

export function matchLocalAliases(query: string): Omit<SymbolSuggestion, "price" | "verified">[] {
    const q = query.trim().toLowerCase();
    if (!q) return [];

    const exactOrSubMatches: { entry: AliasEntry; score: number }[] = [];
    for (const entry of LOCAL_ALIASES) {
        const symLower = entry.symbol.toLowerCase();
        const nameLower = entry.name.toLowerCase();
        let bestScore = 0;

        for (const kw of entry.keywords) {
            if (kw === q) {
                bestScore = Math.max(bestScore, 100);
            } else if (kw.startsWith(q) || q.includes(kw)) {
                bestScore = Math.max(bestScore, 75);
            } else if (q.length >= 2 && kw.includes(q)) {
                bestScore = Math.max(bestScore, 55);
            }
        }

        if (symLower === q || symLower.replace("-usd", "") === q) {
            bestScore = Math.max(bestScore, 95);
        } else if (symLower.startsWith(q) || (q.length >= 2 && nameLower.includes(q))) {
            bestScore = Math.max(bestScore, 45);
        }

        if (bestScore > 0) {
            exactOrSubMatches.push({ entry, score: bestScore });
        }
    }

    exactOrSubMatches.sort((a, b) => b.score - a.score);
    return exactOrSubMatches.slice(0, 5).map(({ entry }) => ({
        symbol: entry.symbol,
        name: entry.name,
        assetType: entry.assetType,
        source: "alias" as const,
    }));
}

export function needsAISuggestion(query: string, directMatchCount: number, forceAI: boolean): boolean {
    if (forceAI) return true;
    const trimmed = query.trim();
    if (trimmed.length < 2) return false;
    if (directMatchCount > 0) return false;

    const hasNonAscii = /[^\x00-\x7F]/.test(trimmed);
    const hasSpaces = /\s/.test(trimmed);
    return hasNonAscii || hasSpaces || trimmed.length >= 2;
}

const aiSuggestionSchema = z.object({
    suggestions: z.array(
        z.object({
            symbol: z.string().trim().min(1).max(24),
            name: z.string().trim().min(1).max(80),
            assetType: z.string().trim().min(1).max(24).optional(),
        })
    ),
});

export function parseAISymbolResponse(text: string): Omit<SymbolSuggestion, "price" | "verified">[] {
    const raw = parseAIJson(text);
    const parsed = aiSuggestionSchema.parse(raw);
    const seen = new Set<string>();
    const out: Omit<SymbolSuggestion, "price" | "verified">[] = [];

    for (const item of parsed.suggestions) {
        const canonical = normalizeYahooTicker(item.symbol);
        if (!canonical || seen.has(canonical)) continue;
        seen.add(canonical);
        out.push({
            symbol: canonical,
            name: item.name,
            assetType: item.assetType || (canonical.endsWith("-USD") ? "Crypto" : "Equity"),
            source: "ai",
        });
    }

    return out.slice(0, 4);
}

const SOURCE_PRIORITY: Record<SymbolSuggestionSource, number> = {
    alias: 3,
    yahoo: 2,
    ai: 1,
};

export function mergeAndRankSuggestions(query: string, candidates: SymbolSuggestion[]): SymbolSuggestion[] {
    const canonicalQuery = normalizeYahooTicker(query);
    const deduped = new Map<string, SymbolSuggestion>();

    for (const item of candidates) {
        const canonical = normalizeYahooTicker(item.symbol);
        if (!canonical) continue;
        const normalized: SymbolSuggestion = { ...item, symbol: canonical };
        const existing = deduped.get(canonical);
        if (!existing) {
            deduped.set(canonical, normalized);
            continue;
        }
        // Keep whichever carries verified live price or higher source priority
        if (
            (!existing.verified && normalized.verified) ||
            (existing.verified === normalized.verified && SOURCE_PRIORITY[normalized.source] > SOURCE_PRIORITY[existing.source])
        ) {
            deduped.set(canonical, normalized);
        }
    }

    const isPrimaryListing = (symbol: string) =>
        (!symbol.includes(".") && !symbol.includes("=")) || symbol.endsWith("-USD");

    return Array.from(deduped.values())
        .sort((a, b) => {
            if (a.verified !== b.verified) return a.verified ? -1 : 1;
            const aExact = a.symbol === canonicalQuery ? 1 : 0;
            const bExact = b.symbol === canonicalQuery ? 1 : 0;
            if (aExact !== bExact) return bExact - aExact;
            const aPrimary = isPrimaryListing(a.symbol) ? 1 : 0;
            const bPrimary = isPrimaryListing(b.symbol) ? 1 : 0;
            if (aPrimary !== bPrimary) return bPrimary - aPrimary;
            if (SOURCE_PRIORITY[a.source] !== SOURCE_PRIORITY[b.source]) {
                return SOURCE_PRIORITY[b.source] - SOURCE_PRIORITY[a.source];
            }
            return a.symbol.localeCompare(b.symbol);
        })
        .slice(0, 6);
}
