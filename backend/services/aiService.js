const {
    AIError,
    getTimeoutMs,
    isTimeoutError,
    resolveAIProvider,
    getOllamaConfig
} = require("../config/aiConfig");
const { callGeminiGenerateContent } = require("../config/gemini");

const DEFAULT_REVIEW_TIMEOUT_MS = 30000;
const ALLOWED_SENTIMENTS = new Set(["Positive", "Neutral", "Negative"]);

const buildReviewPrompt = (reviews) => `
You are an e-commerce product review analyst.

Analyze the customer reviews and return a JSON object.

Use exactly this structure:

{
    "sentiment": "Positive",
    "reviewSummary": "Write 2-3 short sentences summarizing customer opinions.",
    "pros": [
        "Positive point 1",
        "Positive point 2"
    ],
    "cons": [
        "Genuine issue mentioned by customers"
    ]
}

Rules:
- sentiment must be Positive, Neutral, or Negative.
- Include up to 3 pros.
- Include up to 3 cons.
- If no issues are mentioned, use:
  "No specific issues were mentioned in the reviews."
- Never invent features, opinions, or complaints.
- Use simple English.
- Return valid JSON only. Do not include Markdown.

Customer Reviews:
${JSON.stringify(reviews)}
`;

const parseSummaryJson = (rawText) => {
    if (typeof rawText !== "string" || !rawText.trim()) {
        throw new AIError("Empty response from AI model", 502, "AI_BAD_RESPONSE");
    }

    const cleaned = rawText
        .trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/, "");

    let parsed;
    try {
        parsed = JSON.parse(cleaned);
    } catch {
        throw new AIError(
            "AI model returned invalid JSON",
            502,
            "AI_BAD_RESPONSE"
        );
    }

    const sentiment = ALLOWED_SENTIMENTS.has(parsed?.sentiment)
        ? parsed.sentiment
        : "Neutral";

    const reviewSummary =
        typeof parsed?.reviewSummary === "string" && parsed.reviewSummary.trim()
            ? parsed.reviewSummary.trim()
            : "Customer feedback is mixed.";

    const normalizePoints = (items, fallback) => {
        if (!Array.isArray(items)) {
            return fallback ? [fallback] : [];
        }
        const filtered = items
            .filter((item) => typeof item === "string" && item.trim())
            .map((item) => item.trim())
            .slice(0, 3);

        if (filtered.length === 0 && fallback) {
            return [fallback];
        }
        return filtered;
    };

    return {
        sentiment,
        reviewSummary,
        pros: normalizePoints(parsed?.pros, null),
        cons: normalizePoints(
            parsed?.cons,
            "No specific issues were mentioned in the reviews."
        )
    };
};

const callOllamaReviewSummary = async (prompt, timeoutMs) => {
    const { baseUrl, model } = getOllamaConfig();

    try {
        const response = await fetch(`${baseUrl}/api/chat`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                model,
                messages: [
                    {
                        role: "user",
                        content: prompt
                    }
                ],
                stream: false,
                format: "json",
                options: {
                    temperature: 0.3
                }
            }),
            signal: AbortSignal.timeout(timeoutMs)
        });

        if (!response.ok) {
            throw new AIError(
                `Ollama request failed: ${response.status}`,
                502,
                "AI_PROVIDER_ERROR"
            );
        }

        const data = await response.json();
        return parseSummaryJson(data?.message?.content);
    } catch (error) {
        if (error instanceof AIError) {
            throw error;
        }
        if (isTimeoutError(error)) {
            throw new AIError(
                "AI review summary timed out",
                504,
                "AI_TIMEOUT"
            );
        }
        throw new AIError(
            `Ollama request failed: ${error.message}`,
            502,
            "AI_PROVIDER_ERROR"
        );
    }
};

const callGeminiReviewSummary = async (prompt, timeoutMs) => {
    const data = await callGeminiGenerateContent(
        {
            contents: [
                {
                    role: "user",
                    parts: [{ text: prompt }]
                }
            ],
            generationConfig: {
                temperature: 0.3,
                responseMimeType: "application/json"
            }
        },
        timeoutMs
    );

    const parts = data?.candidates?.[0]?.content?.parts || [];
    const text = parts
        .filter((part) => typeof part?.text === "string")
        .map((part) => part.text)
        .join("");

    return parseSummaryJson(text);
};

const generateReviewSummary = async (reviews) => {
    const provider = resolveAIProvider();

    if (!provider) {
        throw new AIError(
            "AI service is not configured. Set GEMINI_API_KEY or OLLAMA_BASE_URL.",
            503,
            "AI_CONFIG_ERROR"
        );
    }

    const timeoutMs = getTimeoutMs("AI_TIMEOUT_MS", DEFAULT_REVIEW_TIMEOUT_MS);
    const prompt = buildReviewPrompt(reviews);

    if (provider === "gemini") {
        return callGeminiReviewSummary(prompt, timeoutMs);
    }

    return callOllamaReviewSummary(prompt, timeoutMs);
};

module.exports = {
    generateReviewSummary
};
