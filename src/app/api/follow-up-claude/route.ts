import {
    contextInstructions,
    parseAIRequest,
    requestAIJson,
    requestAIMultiTurnJson,
    followUpResponseSchema,
} from "@/features/ai/provider";

const systemPrompt = `You are an expert quantitative trading coach answering a trader's follow-up question.
You have access to the trader's detached report snapshot (active open positions, portfolio summary, precomputed analytics summary, closed exits, strategy adherence, optional daily journal/prior report memory digest, and cross-category notes) plus the ongoing conversation.

Instructions:
- ALWAYS reply in the exact same language as the trader's follow-up question (e.g., respond in Traditional/Simplified Chinese when asked in Chinese; respond in English when asked in English).
- Use the active open-position figures (entry price, mark price, quantity, position value, unrealized P/L and %), strategy adherence stats, and journal/prior-report continuity where relevant to give concrete, data-backed answers.
- If mark prices or totals are null/unavailable, state plainly what is missing rather than inventing or guessing prices.
- Never leak internal JSON property names in prose.
- Structure your response in a single JSON object matching this exact format:

{
  "answer": [
    // Array of concise, well-structured response paragraphs (you may use **bold** for key figures or "- " bullet items)
  ]
}

IMPORTANT: You must return ONLY valid JSON with no markdown formatting, no backticks, no code block markers, and no additional text outside the JSON object.`;

export async function POST(request: Request) {
    if (!process.env.AI_API_KEY && !process.env.CLAUDE_API_KEY) {
        return Response.json({ error: "AI API Key not configured. Please add AI_API_KEY or CLAUDE_API_KEY to your environment." }, { status: 400 });
    }
    let payload;
    try {
        payload = parseAIRequest(await request.json(), true);
    } catch {
        return Response.json({ error: "Invalid AI request context or follow-up question." }, { status: 400 });
    }
    try {
        const hasMultiTurnHistory = Boolean(payload.conversationHistory && payload.conversationHistory.length > 0 && payload.followUpQuestion);
        let rawResult: unknown;
        if (hasMultiTurnHistory && payload.followUpQuestion) {
            const { conversationHistory, followUpQuestion, prevResponse: _prev, category, ...baseContext } = payload;
            void _prev;
            rawResult = await requestAIMultiTurnJson(
                systemPrompt + contextInstructions,
                baseContext,
                conversationHistory!,
                followUpQuestion,
                category
            );
        } else {
            rawResult = await requestAIJson(systemPrompt + contextInstructions, payload);
        }
        const parsed = followUpResponseSchema.parse(rawResult);
        return Response.json({ content: [{ type: "text", text: JSON.stringify(parsed) }] });
    } catch (error) {
        console.error("AI request failed:", error);
        return Response.json({ error: error instanceof Error ? error.message : "AI request failed." }, { status: 502 });
    }
}
