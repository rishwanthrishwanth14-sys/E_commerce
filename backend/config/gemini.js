const { AIError, isTimeoutError } = require("./aiConfig");

const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";

const getGeminiConfig = () => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    const model = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;

    if (!apiKey) {
        throw new AIError(
            "GEMINI_API_KEY is missing. Check your environment variables.",
            503,
            "AI_CONFIG_ERROR"
        );
    }

    return {
        apiKey,
        model
    };
};

const callGeminiGenerateContent = async (payload, timeoutMs = 30000) => {
    const { apiKey, model } = getGeminiConfig();
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

    try {
        const response = await fetch(url, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "x-goog-api-key": apiKey
            },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(timeoutMs)
        });

        if (!response.ok) {
            const errorBody = await response.text().catch(() => "");
            throw new AIError(
                `Gemini API failed with status ${response.status}${errorBody ? `: ${errorBody.slice(0, 300)}` : ""}`,
                response.status === 429 ? 429 : 502,
                "AI_PROVIDER_ERROR"
            );
        }

        return await response.json();
    } catch (error) {
        if (error instanceof AIError) {
            throw error;
        }
        if (isTimeoutError(error)) {
            throw new AIError(
                "AI request timed out",
                504,
                "AI_TIMEOUT"
            );
        }
        throw new AIError(
            `Gemini request failed: ${error.message}`,
            502,
            "AI_PROVIDER_ERROR"
        );
    }
};

module.exports = {
    DEFAULT_GEMINI_MODEL,
    getGeminiConfig,
    callGeminiGenerateContent
};
