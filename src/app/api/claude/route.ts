import { contextInstructions, parseAIRequest, requestAIJson, reportResponseSchema } from "@/features/ai/provider";

const systemPrompt = `You are an elite quantitative trading coach and risk manager analyzing a trader's journal and portfolio.
You will receive JSON input containing:
1. "openPositions" & "portfolioSummary": Active unclosed positions with entry price, live mark price (or null if unavailable), quantity, position value, and unrealized PnL.
2. "analyticsSummary": Precomputed statistics across all realized exits (overall expectancy, long/short breakdown, top winners/losers, per-strategy adherence & P/L, and 3-hour open-time windows).
3. "closedTrades", "trades", "strategies": Execution history, notes, and rule-checklist adherence.
4. "memoryDigest" (optional): Prior archived report warnings and recent daily journal reflections.

Your tasks:
1. TIME, STRATEGY & BEHAVIORAL ANALYSIS:
   - Evaluate performance across 3-hour time windows (using analyticsSummary.byTimeWindow or trade timestamps), highlight strategy adherence gaps (if strategies are linked), and note any recurring behavioral patterns connecting recent journal reflections or prior report warnings when present.
   - Keep observations concise, quantitative, and free of raw JSON field names.
2. LIVE EXPOSURE & SAFETY CHECKLIST: Analyze active open positions and portfolio totals to generate 2-4 critical checklist items. Evaluate:
   - Position safety (severe floating drawdowns, unpriced positions)
   - Style alignment (comparing realized long/short edge against current live direction)
   - Concentration & risk exposure (over-concentration in volatile assets or unmanaged positions).

Return ONLY valid JSON matching this exact structure:
{
  "claudeComments": {
    "generalObservations": [
      // 3-4 concise, data-grounded paragraphs covering time windows, execution/strategy discipline, and journal/continuity patterns
    ],
    "recommendations": [
      // 2-4 specific, actionable next steps
    ]
  },
  "liveExposureChecklist": [
    {
      "status": "safe" | "warning" | "danger",
      "title": "Short clear risk title (2-5 words)",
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
