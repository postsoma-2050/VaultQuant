import type { Trades } from "@/types";
import type { Strategy } from "@/types/strategies.types";
import type { AIPayload, OpenPositionPayload, PortfolioRiskSummary, ReportType } from "@/types/tradeAI.types";
import { parseRealizedResult } from "@/features/calendar/realizedResult";
import { getAnalyticsCloses } from "@/features/statistics/getDataForSummary";
import { isActiveOpenTrade, normalizeSymbol } from "@/features/positions/aggregatePositions";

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

export function buildAIContext(
    trades: Trades[],
    prices: Record<string, number | null>,
    strategies: Strategy[],
    capturedAt = new Date().toISOString()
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

    const context: AIPayload = {
        capturedAt,
        openPositions,
        portfolioSummary: summarizePositions(openPositions),
        // Realized reductions of still-open campaigns belong here too. Event
        // results replace the parent aggregate so final closes aren't counted twice.
        closedTrades: getAnalyticsCloses(trades).map((close) => ({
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
