import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

const stringList = z.array(z.string());
export const reportResponseSchema = z.object({
    claudeComments: z.object({ generalObservations: stringList, recommendations: stringList }),
    liveExposureChecklist: z.array(z.object({
        status: z.enum(["safe", "warning", "danger"]), title: z.string(), message: z.string(),
    })).optional(),
});
export const followUpResponseSchema = z.object({ answer: stringList });

const contextSchema = z.object({
    openPositions: z.array(z.record(z.unknown())).optional(),
    portfolioSummary: z.record(z.unknown()).nullable().optional(),
    closedTrades: z.array(z.record(z.unknown())).optional(),
    trades: z.array(z.record(z.unknown())).optional(),
    strategies: z.array(z.record(z.unknown())).optional(),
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

export function parseAIJson(text: string): unknown {
    let clean = text.trim();
    if (clean.startsWith("```")) clean = clean.replace(/^```[^\n]*\n?/, "").replace(/\s*```$/, "").trim();
    const start = clean.indexOf("{");
    const end = clean.lastIndexOf("}");
    return JSON.parse(start >= 0 && end > start ? clean.slice(start, end + 1) : clean);
}

/** Called only from API routes. Importing this module performs no I/O. */
export async function requestAIJson(system: string, payload: unknown): Promise<unknown> {
    const apiKey = process.env.AI_API_KEY || process.env.CLAUDE_API_KEY;
    if (!apiKey) throw new Error("AI API Key not configured.");
    const model = process.env.AI_MODEL || "claude-3-7-sonnet-20250219";
    const baseURL = process.env.AI_BASE_URL;
    const userContent = JSON.stringify(payload);
    let text: string;
    if (baseURL) {
        const response = await fetch(`${baseURL.replace(/\/$/, "")}/chat/completions`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
            body: JSON.stringify({ model, messages: [{ role: "system", content: system }, { role: "user", content: userContent }], temperature: 1, max_tokens: 4000 }),
        });
        if (!response.ok) throw new Error(`AI API request failed: ${response.status}`);
        const body = await response.json();
        text = body.choices?.[0]?.message?.content ?? "";
    } else {
        const response = await new Anthropic({ apiKey }).messages.create({
            model, max_tokens: 4000, temperature: 1, system,
            messages: [{ role: "user", content: userContent }],
        });
        text = response.content.filter((block) => block.type === "text").map((block) => block.text).join("\n");
    }
    if (typeof text !== "string" || !text.trim()) throw new Error("Empty or invalid response from AI.");
    return parseAIJson(text);
}

export const contextInstructions = `
Data semantics:
- "closedTrades" contains realized exit events (including partial reductions of still-open campaigns), not one row per campaign. Group by tradeId when counting campaigns. Never add parent trades[].result to these event results.
- "trades" contains original campaign metadata, notes, strategyId, appliedOpenRules, appliedCloseRules, initial entry details and closeEvents. Adds are not realized closes. Open-position P/L is separate from realized event P/L.
- "strategies" contains strategy definitions. Match by strategyId and distinguish recorded applied-rule satisfaction from current definitions. Do not infer compliance when evidence is absent.
- All context is a snapshot as of capturedAt, not a promise of current market prices. Null marks, P/L or totals mean unavailable, never zero or break-even. If any position is unpriced, do not claim that the portfolio totals or risk assessment are complete.
- Archived reports may lack trade or strategy snapshots. Use only supplied context and previous conversation; state the limitation instead of inventing missing history.
`;
