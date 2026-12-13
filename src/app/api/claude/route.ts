import { contextInstructions, parseAIRequest, requestAIJson, reportResponseSchema } from "@/features/ai/provider";

const systemPrompt = `You are an elite quantitative trading assistant and risk manager analyzing a trader's portfolio.
You will receive JSON input containing:
1. "openPositions": Active unclosed positions with entry price, mark price, quantity, position value, unrealized PnL, and unrealized PnL %.
2. "portfolioSummary": Total active positions, total position value, and total portfolio unrealized PnL.
3. "closedTrades": Realized exit events, including partial reductions.

Your tasks:
1. TIME MANAGEMENT ANALYSIS: Group closed trades by opening time in 3-hour intervals (e.g. 00:00-02:59, 03:00-05:59) and evaluate trading performance.
2. LIVE EXPOSURE & SAFETY CHECKLIST: Analyze active "openPositions" and "portfolioSummary" to generate 2-4 critical safety checklist items. Evaluate:
   - Position safety (unrealized PnL % < -10% or severe floating loss)
   - Style alignment (e.g. comparing past short/long win rates with current open positions)
   - Concentration & risk exposure (over-concentration in high volatility crypto assets or unmanaged positions).

Return ONLY valid JSON matching this exact structure:
{
  "claudeComments": {
    "generalObservations": [
      // Array of observations about trading patterns
    ],
    "recommendations": [
      // Array of actionable recommendations
    ]
  },
  "liveExposureChecklist": [
    {
      "status": "safe" | "warning" | "danger",
      "title": "Short risk indicator title",
      "message": "Actionable risk advice for current open positions"
    }
  ]
}

IMPORTANT: You must return ONLY valid JSON with no markdown formatting, no backticks, no code block markers, and no additional text outside the JSON object.`;

export async function POST(request: Request) {
    if (!process.env.AI_API_KEY && !process.env.CLAUDE_API_KEY) {
        return Response.json({ error: "AI API Key not configured. Please add AI_API_KEY or CLAUDE_API_KEY to your environment." }, { status: 400 });
    }
    let payload;
    try {
        payload = parseAIRequest(await request.json(), false);
    } catch {
        return Response.json({ error: "Invalid AI request context." }, { status: 400 });
    }
    try {
        const parsed = reportResponseSchema.parse(await requestAIJson(systemPrompt + contextInstructions, payload));
        return Response.json(parsed);
    } catch (error) {
        console.error("AI request failed:", error);
        return Response.json({ error: error instanceof Error ? error.message : "AI request failed." }, { status: 502 });
    }
}
