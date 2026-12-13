import { contextInstructions, parseAIRequest, requestAIJson, followUpResponseSchema } from "@/features/ai/provider";

const systemPrompt = `You are an expert quantitative trading assistant and risk coach answering a trader's follow-up question.
You have access to:
1. "openPositions": Active unclosed positions with symbol, direction (buy/sell), entry price, current mark price, quantity, position value ($), unrealized PnL ($), and unrealized PnL (%).
2. "portfolioSummary": Summary of active positions, total position value ($), and total portfolio unrealized PnL ($ and %).
3. "closedTrades": Realized exit events, including partial reductions.
4. "prevResponse": Previous report analysis context.

Instructions:
- Use the active "openPositions" data (entry price, mark price, quantity, unrealized PnL, PnL %) to specifically and accurately answer questions about active trades, unstopped positions, risk exposure, and portfolio health.
- Structure your response in a single JSON object matching this exact format:

{
  "answer": [
    // Array of detailed response paragraphs addressing the follow-up question using concrete data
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
        const parsed = followUpResponseSchema.parse(await requestAIJson(systemPrompt + contextInstructions, payload));
        return Response.json({ content: [{ type: "text", text: JSON.stringify(parsed) }] });
    } catch (error) {
        console.error("AI request failed:", error);
        return Response.json({ error: error instanceof Error ? error.message : "AI request failed." }, { status: 502 });
    }
}
