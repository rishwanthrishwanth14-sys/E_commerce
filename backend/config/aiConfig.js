class AIError extends Error {
    constructor(message, statusCode = 500, code = "AI_ERROR") {
        super(message);
        this.name = "AIError";
        this.statusCode = statusCode;
        this.code = code;
    }
}

const getTimeoutMs = (envName, fallbackMs) => {
    const parsed = Number.parseInt(process.env[envName], 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallbackMs;
};

const isTimeoutError = (error) =>
    error?.name === "TimeoutError" ||
    error?.name === "AbortError" ||
    error?.code === "ABORT_ERR";

const resolveAIProvider = () => {
    const explicit = process.env.AI_PROVIDER?.trim().toLowerCase();

    if (explicit) {
        if (explicit === "ollama" || explicit === "gemini") {
            return explicit;
        }
        throw new AIError(
            `Unsupported AI_PROVIDER "${explicit}". Use "ollama" or "gemini".`,
            503,
            "AI_CONFIG_ERROR"
        );
    }

    if (process.env.GEMINI_API_KEY?.trim()) {
        return "gemini";
    }

    if (process.env.OLLAMA_BASE_URL?.trim()) {
        return "ollama";
    }

    return null;
};

const getOllamaConfig = () => {
    const rawBaseUrl = process.env.OLLAMA_BASE_URL?.trim();
    const model = process.env.OLLAMA_MODEL?.trim() || "qwen2.5:3b";

    if (!rawBaseUrl) {
        throw new AIError(
            "OLLAMA_BASE_URL is missing. Set OLLAMA_BASE_URL or switch AI_PROVIDER to gemini.",
            503,
            "AI_CONFIG_ERROR"
        );
    }

    const baseUrl = rawBaseUrl.replace(/\/+$/, "");

    return {
        baseUrl,
        model
    };
};

module.exports = {
    AIError,
    getTimeoutMs,
    isTimeoutError,
    resolveAIProvider,
    getOllamaConfig
};
