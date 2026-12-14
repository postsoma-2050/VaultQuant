import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { AIConversationMessage } from "@/types/tradeAI.types";

const stringList = z.array(z.string());
export const reportResponseSchema = z.object({
    claudeComments: z.object({ generalObservations: stringList, recommendations: stringList }),
    liveExposureChecklist: z.array(z.object({
        status: z.enum(["safe", "warning", "danger"]), title: z.string(), message: z.string(),
    })).optional(),
});
export const followUpResponseSchema = z.object({ answer: stringList });

const conversationMessageSchema = z.object({
    role: z.enum(["user", "assistant"]),
    content: z.string(),
});

const contextSchema = z.object({
    openPositions: z.array(z.record(z.unknown())).optional(),
    portfolioSummary: z.record(z.unknown()).nullable().optional(),
    closedTrades: z.array(z.record(z.unknown())).optional(),
    trades: z.array(z.record(z.unknown())).optional(),
    strategies: z.array(z.record(z.unknown())).optional(),
    analyticsSummary: z.record(z.unknown()).optional(),
    memoryDigest: z.record(z.unknown()).optional(),
    conversationHistory: z.array(conversationMessageSchema).optional(),
    crossCategorySummary: z.string().optional(),
    capturedAt: z.string().optional(),
    category: z.string().optional(),
    prevResponse: z.union([z.string(), z.array(z.unknown())]).optional(),
    followUpQuestion: z.string().trim().min(1).optional(),
});

export function parseAIRequest(data: unknown, followUp = false) {
    const parsed = contextSchema.parse(Array.isArray(data) && !followUp ? { closedTrades: data } : data);
    if (followUp && !parsed.followUpQuestion) throw new Error("A follow-up question is required.");
    return {
        ...parsed,
        openPositions: parsed.openPositions ?? [],
        portfolioSummary: parsed.portfolioSummary ?? null,
        // Legacy trade arrays may include open positions. Do not label those as
        // historical closes when the explicit realized-event list is absent.
        closedTrades: parsed.closedTrades ?? (parsed.trades ?? []).filter((trade) => trade.isClosed === true || Boolean(trade.closeDate)),
        trades: parsed.trades ?? [],
        strategies: parsed.strategies ?? [],
    };
}

export function compactPayloadForLLM<
    T extends {
        trades?: Record<string, unknown>[];
        closedTrades?: Record<string, unknown>[];
    },
>(payload: T): T & { contextTruncated?: { totalTrades: number; includedTrades: number; totalClosedEvents: number; includedClosedEvents: number } } {
    const trades = payload.trades ?? [];
    const closedTrades = payload.closedTrades ?? [];
    const maxTrades = 40;
    const maxClosed = 60;
    if (trades.length <= maxTrades && closedTrades.length <= maxClosed) {
        return payload;
    }

    const trimmedTrades = trades.slice(-maxTrades).map((trade) => {
        if (typeof trade.notes === "string" && trade.notes.length > 300) {
            return { ...trade, notes: `${trade.notes.slice(0, 300)}…` };
        }
        return trade;
    });

    return {
        ...payload,
        trades: trimmedTrades,
        closedTrades: closedTrades.slice(-maxClosed),
        contextTruncated: {
            totalTrades: trades.length,
            includedTrades: trimmedTrades.length,
            totalClosedEvents: closedTrades.length,
            includedClosedEvents: Math.min(closedTrades.length, maxClosed),
        },
    };
}

export function parseAIJson(text: string): unknown {
    let clean = text.trim();
    if (clean.startsWith("```")) clean = clean.replace(/^```[^\n]*\n?/, "").replace(/\s*```$/, "").trim();
    const start = clean.indexOf("{");
    const end = clean.lastIndexOf("}");
    return JSON.parse(start >= 0 && end > start ? clean.slice(start, end + 1) : clean);
}

async function callModel(system: string, messages: AIConversationMessage[]): Promise<unknown> {
    const apiKey = process.env.AI_API_KEY || process.env.CLAUDE_API_KEY;
    if (!apiKey) throw new Error("AI API Key not configured.");
    const model = process.env.AI_MODEL || "claude-3-7-sonnet-20250219";
    const baseURL = process.env.AI_BASE_URL;
    let text: string;
    if (baseURL) {
        const response = await fetch(`${baseURL.replace(/\/$/, "")}/chat/completions`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
            body: JSON.stringify({
                model,
                messages: [{ role: "system", content: system }, ...messages],
                temperature: 0.3,
                max_tokens: 4000,
            }),
        });
        if (!response.ok) throw new Error(`AI API request failed: ${response.status}`);
        const body = await response.json();
        text = body.choices?.[0]?.message?.content ?? "";
    } else {
        const response = await new Anthropic({ apiKey }).messages.create({
            model,
            max_tokens: 4000,
            temperature: 0.3,
            system,
            messages,
        });
        text = response.content.filter((block) => block.type === "text").map((block) => block.text).join("\n");
    }
    if (typeof text !== "string" || !text.trim()) throw new Error("Empty or invalid response from AI.");
    return parseAIJson(text);
}

/** Called only from API routes. Importing this module performs no I/O. */
export async function requestAIJson(system: string, payload: unknown): Promise<unknown> {
    const compacted =
        payload && typeof payload === "object" && !Array.isArray(payload)
            ? compactPayloadForLLM(payload as Record<string, unknown>)
            : payload;
    return callModel(system, [{ role: "user", content: JSON.stringify(compacted) }]);
}

export async function requestAIMultiTurnJson(
    system: string,
    baseContext: Record<string, unknown>,
    conversationHistory: AIConversationMessage[],
    followUpQuestion: string,
    category?: string
): Promise<unknown> {
    const compactedContext = compactPayloadForLLM(baseContext);
    const messages: AIConversationMessage[] = [
        {
            role: "user",
            content: `Portfolio & ledger snapshot (${category ?? "report"} view):\n${JSON.stringify(compactedContext)}`,
        },
    ];

    const recentTurns = conversationHistory.slice(-12).filter((m) => m.content.trim() !== "");
    for (const turn of recentTurns) {
        const last = messages[messages.length - 1];
        if (last && last.role === turn.role) {
            last.content = `${last.content}\n\n${turn.content}`;
        } else {
            messages.push({ role: turn.role, content: turn.content });
        }
    }

    const questionContent = `Follow-up question: ${followUpQuestion}`;
    const tail = messages[messages.length - 1];
    if (tail && tail.role === "user") {
        tail.content = `${tail.content}\n\n${questionContent}`;
    } else {
        messages.push({ role: "user", content: questionContent });
    }

    return callModel(system, messages);
}

export const contextInstructions = `
Data semantics:
- "analyticsSummary" (when present) contains precomputed exact statistics over all realized exits, per-direction stats, net-P&L symbol rankings, per-strategy adherence & P&L, and 3-hour time windows. Prefer these precomputed figures instead of recalculating large arrays mentally.
- "closedTrades" contains realized exit events (including partial reductions of still-open campaigns), not one row per campaign. Group by tradeId when counting campaigns. Never add parent trades[].result to these event results.
- "trades" contains original campaign metadata, notes, strategyId, appliedOpenRules, appliedCloseRules, initial entry details and closeEvents (when "contextTruncated" is present, "trades" contains only the latest slice while "analyticsSummary" covers 100% of history). Adds are not realized closes. Open-position P/L is separate from realized event P/L.
- "strategies" contains strategy definitions. Match by strategyId and distinguish recorded applied-rule satisfaction from current definitions. Do not infer compliance when evidence is absent.
- "memoryDigest" (when present) provides prior archived report highlights/risk flags and recent daily journal entries for continuity; reference recurring behavioral themes only when supported by the digest.
- "crossCategorySummary" (when present) summarizes key insights and follow-up Q&A from other report tabs in this session for cross-tab continuity.
- All context is a snapshot as of capturedAt, not a promise of current market prices. Null marks, P/L or totals mean unavailable, never zero or break-even. If any position is unpriced, do not claim that the portfolio totals or risk assessment are complete.
- Never mention raw internal JSON field names (such as "tradeId", "strategyId", "closedTrades", "appliedOpenRules", "analyticsSummary", "memoryDigest") in user-facing prose; speak in plain trading terms.
- Archived reports may lack trade or strategy snapshots. Use only supplied context and previous conversation; state the limitation instead of inventing missing history.
`;
