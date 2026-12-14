import type { Trades } from "@/types";
import type { Strategy } from "@/types/strategies.types";
import type {
    AIAnalyticsDirectionStats,
    AIAnalyticsStrategyStats,
    AIAnalyticsSummary,
    AIAnalyticsSymbolStats,
    AIAnalyticsTimeWindowStats,
    AIMemoryDigest,
    AIPayload,
    OpenPositionPayload,
    PortfolioRiskSummary,
    ReportType,
} from "@/types/tradeAI.types";
import { parseRealizedResult } from "@/features/calendar/realizedResult";
import { getAnalyticsCloses, type AnalyticsClose } from "@/features/statistics/getDataForSummary";
import { isActiveOpenTrade, normalizeSymbol } from "@/features/positions/aggregatePositions";

const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

export function validMarketPrice(value: unknown): number | null {
    const price = parseRealizedResult(value);
    return price !== undefined && price > 0 ? price : null;
}

export function summarizePositions(positions: OpenPositionPayload[]): PortfolioRiskSummary {
    const unpricedPositions = positions.filter((position) =>
        position.positionValue === null || position.unrealizedPnL === null
    ).length;
    const cost = positions.reduce((sum, position) => sum + (position.entryPrice ?? 0) * position.quantity, 0);
    const pnl = positions.reduce((sum, position) => sum + (position.unrealizedPnL ?? 0), 0);
    // Partial sums are not portfolio totals. Unknown quotes must stay unknown.
    return {
        totalOpenPositions: positions.length,
        unpricedPositions,
        totalPositionValue: unpricedPositions ? null : positions.reduce((sum, position) => sum + (position.positionValue ?? 0), 0),
        totalUnrealizedPnL: unpricedPositions ? null : pnl,
        totalUnrealizedPnLPercent: unpricedPositions ? null : cost > 0 ? pnl / cost * 100 : 0,
    };
}

function summarizeGroup(closes: { result: number }[]): { exitCount: number; winRate: number; totalPnL: number } {
    if (closes.length === 0) return { exitCount: 0, winRate: 0, totalPnL: 0 };
    const wins = closes.filter((c) => c.result > 0).length;
    const totalPnL = closes.reduce((sum, c) => sum + c.result, 0);
    return {
        exitCount: closes.length,
        winRate: round2((wins / closes.length) * 100),
        totalPnL: round2(totalPnL),
    };
}

function getThreeHourWindow(time?: string): string {
    const match = (time || "").trim().match(/^(\d{1,2})/);
    if (!match) return "Unknown time";
    const hour = Number(match[1]);
    if (!Number.isFinite(hour) || hour < 0 || hour > 23) return "Unknown time";
    const start = Math.floor(hour / 3) * 3;
    const end = start + 2;
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${pad(start)}:00-${pad(end)}:59`;
}

export function computeAnalyticsSummary(
    trades: Trades[],
    closes: AnalyticsClose[],
    strategies: Strategy[]
): AIAnalyticsSummary {
    let wins = 0;
    let losses = 0;
    let grossProfit = 0;
    let grossLoss = 0;
    let totalPnL = 0;

    for (const c of closes) {
        totalPnL += c.result;
        if (c.result > 0) {
            wins += 1;
            grossProfit += c.result;
        } else if (c.result < 0) {
            losses += 1;
            grossLoss += Math.abs(c.result);
        }
    }

    const totalExitEvents = closes.length;
    const totalCampaigns = new Set(closes.map((c) => c.trade.id)).size;

    const buyCloses = closes.filter((c) => c.positionType.toLowerCase() !== "sell");
    const sellCloses = closes.filter((c) => c.positionType.toLowerCase() === "sell");

    const byDirection: { buy: AIAnalyticsDirectionStats; sell: AIAnalyticsDirectionStats } = {
        buy: summarizeGroup(buyCloses),
        sell: summarizeGroup(sellCloses),
    };

    const bySymbolMap = new Map<string, AnalyticsClose[]>();
    for (const c of closes) {
        const sym = normalizeSymbol(c.symbolName) || c.symbolName;
        const arr = bySymbolMap.get(sym) ?? [];
        arr.push(c);
        bySymbolMap.set(sym, arr);
    }

    const allSymbolStats: AIAnalyticsSymbolStats[] = Array.from(bySymbolMap.entries()).map(([symbolName, list]) => ({
        symbolName,
        ...summarizeGroup(list),
    }));

    const topWinners = [...allSymbolStats]
        .filter((s) => s.totalPnL > 0)
        .sort((a, b) => b.totalPnL - a.totalPnL)
        .slice(0, 5);
    const topLosers = [...allSymbolStats]
        .filter((s) => s.totalPnL < 0)
        .sort((a, b) => a.totalPnL - b.totalPnL)
        .slice(0, 5);

    const strategyMap = new Map(strategies.map((s) => [s.id, s]));
    const strategyGroups = new Map<string, { trades: Trades[]; closes: AnalyticsClose[] }>();

    for (const trade of trades) {
        if (!trade.strategyId) continue;
        const entry = strategyGroups.get(trade.strategyId) ?? { trades: [], closes: [] };
        entry.trades.push(trade);
        strategyGroups.set(trade.strategyId, entry);
    }
    for (const close of closes) {
        const sid = close.trade.strategyId;
        if (!sid) continue;
        const entry = strategyGroups.get(sid) ?? { trades: [], closes: [] };
        entry.closes.push(close);
        strategyGroups.set(sid, entry);
    }

    const byStrategy: AIAnalyticsStrategyStats[] = Array.from(strategyGroups.entries()).map(([strategyId, group]) => {
        const def = strategyMap.get(strategyId);
        const totalDefinedRules = def ? def.openPositionRules.length + def.closePositionRules.length : 0;
        let adherenceSum = 0;
        let adherenceCount = 0;

        if (totalDefinedRules > 0) {
            for (const t of group.trades) {
                const followed =
                    (t.appliedOpenRules?.filter((r) => r.satisfied !== false).length ?? 0) +
                    (t.appliedCloseRules?.filter((r) => r.satisfied !== false).length ?? 0);
                adherenceSum += Math.min(100, (followed / totalDefinedRules) * 100);
                adherenceCount += 1;
            }
        }

        const perf = summarizeGroup(group.closes);
        return {
            strategyId,
            strategyName: def?.strategyName || group.trades[0]?.strategyName || "Deleted strategy",
            linkedTrades: group.trades.length,
            ...perf,
            avgRuleAdherencePercent: adherenceCount > 0 ? round2(adherenceSum / adherenceCount) : null,
        };
    });

    const windowMap = new Map<string, AnalyticsClose[]>();
    for (const close of closes) {
        const win = getThreeHourWindow(close.trade.openTime || close.time);
        const arr = windowMap.get(win) ?? [];
        arr.push(close);
        windowMap.set(win, arr);
    }

    const byTimeWindow: AIAnalyticsTimeWindowStats[] = Array.from(windowMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([window, list]) => ({
            window,
            ...summarizeGroup(list),
        }));

    return {
        overall: {
            totalExitEvents,
            totalCampaigns,
            wins,
            losses,
            winRate: totalExitEvents > 0 ? round2((wins / totalExitEvents) * 100) : 0,
            totalRealizedPnL: round2(totalPnL),
            profitFactor: grossLoss > 0 ? round2(grossProfit / grossLoss) : null,
            avgWin: wins > 0 ? round2(grossProfit / wins) : null,
            avgLoss: losses > 0 ? round2(-grossLoss / losses) : null,
        },
        byDirection,
        bySymbol: {
            topWinners,
            topLosers,
        },
        byStrategy,
        byTimeWindow,
    };
}

export function buildAIContext(
    trades: Trades[],
    prices: Record<string, number | null>,
    strategies: Strategy[],
    capturedAt = new Date().toISOString(),
    memoryDigest?: AIMemoryDigest | null
): AIPayload {
    const normalizedPrices = Object.fromEntries(Object.entries(prices).map(([symbol, price]) => [normalizeSymbol(symbol), price]));
    const openPositions: OpenPositionPayload[] = trades
        .filter(isActiveOpenTrade)
        .map((trade) => {
            // quantity and entryPrice already reflect ledger replay/VWAP. Do not
            // subtract closeEvents again after a partial reduction.
            const quantity = parseRealizedResult(trade.quantity) ?? 0;
            const entryPrice = validMarketPrice(trade.entryPrice);
            const markPrice = validMarketPrice(normalizedPrices[normalizeSymbol(trade.symbolName)]);
            const priced = markPrice !== null && entryPrice !== null && quantity > 0;
            const direction = trade.positionType.toLowerCase() === "sell" ? -1 : 1;
            return {
                symbolName: normalizeSymbol(trade.symbolName),
                positionType: direction === -1 ? "sell" : "buy",
                quantity,
                entryPrice,
                markPrice,
                positionValue: priced ? markPrice * quantity : null,
                unrealizedPnL: priced ? (markPrice - entryPrice) * quantity * direction : null,
                unrealizedPnLPercent: priced ? (markPrice - entryPrice) / entryPrice * 100 * direction : null,
            };
        });

    const analyticsCloses = getAnalyticsCloses(trades);
    const analyticsSummary = computeAnalyticsSummary(trades, analyticsCloses, strategies);

    const context: AIPayload = {
        capturedAt,
        openPositions,
        portfolioSummary: summarizePositions(openPositions),
        // Realized reductions of still-open campaigns belong here too. Event
        // results replace the parent aggregate so final closes aren't counted twice.
        closedTrades: analyticsCloses.map((close) => ({
            tradeId: close.trade.id,
            eventId: close.id,
            symbolName: close.symbolName,
            positionType: close.positionType,
            openDate: close.trade.openDate,
            openTime: close.trade.openTime,
            closeDate: close.date,
            closeTime: close.time,
            result: String(close.result),
        })),
        trades,
        strategies,
        analyticsSummary,
        ...(memoryDigest ? { memoryDigest } : {}),
    };
    // Detach from mutable callers; this exact serializable snapshot is saved and
    // reused for follow-ups, even after current trades or strategies change.
    return JSON.parse(JSON.stringify(context)) as AIPayload;
}

export function getReportContext(report: ReportType): Partial<AIPayload> {
    if (report.aiContext) return report.aiContext;
    // Older reports have no trade/strategy snapshot. Never fill those gaps from
    // the current account or refresh archived marks with today's quotes.
    return {
        openPositions: report.openPositions ?? [],
        portfolioSummary: report.portfolioSummary ?? undefined,
        closedTrades: [],
        trades: [],
        strategies: [],
    };
}
