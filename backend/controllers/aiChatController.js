const {
    AIError,
    getTimeoutMs,
    isTimeoutError,
    resolveAIProvider,
    getOllamaConfig
} = require("../config/aiConfig");
const { callGeminiGenerateContent } = require("../config/gemini");
const { runProductSearch } = require("../services/aiProducrToolService");

const DEFAULT_CHAT_TIMEOUT_MS = 45000;
const MAX_TOOL_ROUNDS = 3;

const buildSystemPrompt = (userRole) => `
You are an e-commerce AI shopping assistant.

The logged-in user role is: ${userRole}.

Help customers find and understand products.

PRODUCT SEARCH RULES:

1. When customers ask to find products, always use the search_products tool.

2. Use only actual products returned by the database.

3. Never invent product names, prices, quantities, or availability.

4. Show the actual database price without changing its value or currency.

5. Never generate image URLs or Markdown image links.

6. Use the image field only if the database provides an actual image path.

7. If fewer products are returned than requested, explain that only those matching products were found.

8. Keep answers simple and helpful.
`;

const OLLAMA_TOOLS = [
    {
        type: "function",
        function: {
            name: "search_products",
            description:
                "Search available products in the e-commerce database. Use this when customers ask to find, compare, or filter products.",
            parameters: {
                type: "object",
                properties: {
                    keyword: {
                        type: "string",
                        description: "Product name or keyword to search for"
                    },
                    maxPrice: {
                        type: "number",
                        description: "Maximum product price"
                    },
                    inStock: {
                        type: "boolean",
                        description: "Set true to show only products currently in stock"
                    },
                    limit: {
                        type: "integer",
                        description: "Maximum number of products to return. Between 1 and 10."
                    }
                },
                required: []
            }
        }
    }
];

const GEMINI_TOOLS = [
    {
        functionDeclarations: [
            {
                name: "search_products",
                description:
                    "Search available products in the e-commerce database. Use this when customers ask to find, compare, or filter products.",
                parameters: {
                    type: "OBJECT",
                    properties: {
                        keyword: {
                            type: "STRING",
                            description: "Product name or keyword to search for"
                        },
                        maxPrice: {
                            type: "NUMBER",
                            description: "Maximum product price"
                        },
                        inStock: {
                            type: "BOOLEAN",
                            description: "Set true to show only products currently in stock"
                        },
                        limit: {
                            type: "INTEGER",
                            description: "Maximum number of products to return. Between 1 and 10."
                        }
                    }
                }
            }
        ]
    }
];

const getRemainingMs = (deadline) => {
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
        throw new AIError("AI assistant timed out", 504, "AI_TIMEOUT");
    }
    return remaining;
};

const parseToolArgs = (rawArgs) => {
    if (!rawArgs) {
        return {};
    }
    if (typeof rawArgs === "string") {
        try {
            const parsed = JSON.parse(rawArgs);
            return parsed && typeof parsed === "object" ? parsed : {};
        } catch {
            return {};
        }
    }
    return typeof rawArgs === "object" ? rawArgs : {};
};

const executeTool = async (functionName, rawArgs) => {
    if (functionName !== "search_products") {
        return {
            toolResult: {
                success: false,
                message: "Unknown tool requested"
            },
            products: null
        };
    }

    const args = parseToolArgs(rawArgs);
    const toolResult = await runProductSearch(args);

    return {
        toolResult,
        products: toolResult.success ? toolResult.products : null
    };
};

const runOllamaChat = async (systemPrompt, userMessage, deadline) => {
    const { baseUrl, model } = getOllamaConfig();
    const messages = [
        { role: "system", content: systemPrompt },
        { role: "user", content: userMessage }
    ];
    let products = [];

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
        const remainingMs = getRemainingMs(deadline);

        let ollamaResponse;
        try {
            ollamaResponse = await fetch(`${baseUrl}/api/chat`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    model,
                    messages,
                    tools: OLLAMA_TOOLS,
                    stream: false
                }),
                signal: AbortSignal.timeout(remainingMs)
            });
        } catch (error) {
            if (isTimeoutError(error)) {
                throw new AIError("AI assistant timed out", 504, "AI_TIMEOUT");
            }
            throw new AIError(
                `Ollama request failed: ${error.message}`,
                502,
                "AI_PROVIDER_ERROR"
            );
        }

        if (!ollamaResponse.ok) {
            throw new AIError(
                `Ollama returned status ${ollamaResponse.status}`,
                502,
                "AI_PROVIDER_ERROR"
            );
        }

        const data = await ollamaResponse.json();
        const aiMessage = data?.message;

        if (!aiMessage) {
            throw new AIError("Empty response from AI model", 502, "AI_BAD_RESPONSE");
        }

        const toolCalls = aiMessage.tool_calls || [];

        if (toolCalls.length === 0) {
            if (
                typeof aiMessage.content !== "string" ||
                !aiMessage.content.trim()
            ) {
                throw new AIError("Empty response from AI model", 502, "AI_BAD_RESPONSE");
            }

            return {
                reply: aiMessage.content,
                products
            };
        }

        messages.push(aiMessage);

        for (const toolCall of toolCalls) {
            const functionName = toolCall.function?.name;
            const { toolResult, products: foundProducts } = await executeTool(
                functionName,
                toolCall.function?.arguments
            );

            if (foundProducts) {
                products = foundProducts;
            }

            messages.push({
                role: "tool",
                tool_name: functionName,
                content: JSON.stringify(toolResult)
            });
        }
    }

    throw new AIError("AI tool-calling limit reached", 502, "AI_TOOL_LIMIT");
};

const runGeminiChat = async (systemPrompt, userMessage, deadline) => {
    const contents = [
        {
            role: "user",
            parts: [{ text: userMessage }]
        }
    ];
    let products = [];

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
        const remainingMs = getRemainingMs(deadline);

        const data = await callGeminiGenerateContent(
            {
                systemInstruction: {
                    parts: [{ text: systemPrompt }]
                },
                contents,
                tools: GEMINI_TOOLS
            },
            remainingMs
        );

        const modelContent = data?.candidates?.[0]?.content;
        const parts = modelContent?.parts || [];

        if (!modelContent || parts.length === 0) {
            throw new AIError("Empty response from AI model", 502, "AI_BAD_RESPONSE");
        }

        const functionCalls = parts.filter((part) => part?.functionCall);

        if (functionCalls.length === 0) {
            const reply = parts
                .filter((part) => typeof part?.text === "string")
                .map((part) => part.text)
                .join("")
                .trim();

            if (!reply) {
                throw new AIError("Empty response from AI model", 502, "AI_BAD_RESPONSE");
            }

            return {
                reply,
                products
            };
        }

        contents.push(modelContent);

        const responseParts = [];
        for (const part of functionCalls) {
            const functionName = part.functionCall?.name;
            const { toolResult, products: foundProducts } = await executeTool(
                functionName,
                part.functionCall?.args
            );

            if (foundProducts) {
                products = foundProducts;
            }

            const functionResponse = {
                name: functionName,
                response: toolResult
            };
            if (part.functionCall?.id) {
                functionResponse.id = part.functionCall.id;
            }

            responseParts.push({ functionResponse });
        }

        contents.push({
            role: "user",
            parts: responseParts
        });
    }

    throw new AIError("AI tool-calling limit reached", 502, "AI_TOOL_LIMIT");
};

const sendMessage = async (req, res) => {
    try {
        const message = req.body?.message;

        // Validate user message
        if (
            typeof message !== "string" ||
            message.trim().length === 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Please enter a message"
            });
        }

        if (message.trim().length > 1000) {
            return res.status(400).json({
                success: false,
                message: "Message cannot exceed 1000 characters"
            });
        }

        const provider = resolveAIProvider();

        if (!provider) {
            return res.status(503).json({
                success: false,
                message: "AI assistant is not configured"
            });
        }

        // Identify logged-in user
        const userRole =
            req.user.role === "customer"
                ? "customer"
                : "admin";

        const systemPrompt = buildSystemPrompt(userRole);
        const totalTimeoutMs = getTimeoutMs(
            "AI_CHAT_TIMEOUT_MS",
            DEFAULT_CHAT_TIMEOUT_MS
        );
        const deadline = Date.now() + totalTimeoutMs;

        const result =
            provider === "gemini"
                ? await runGeminiChat(systemPrompt, message.trim(), deadline)
                : await runOllamaChat(systemPrompt, message.trim(), deadline);

        return res.status(200).json({
            success: true,
            userRole,
            reply: result.reply,
            products: result.products
        });

    } catch (error) {
        console.error("AI Chat Error:", error.message);

        const statusCode = error instanceof AIError ? error.statusCode : 500;
        const message =
            statusCode === 503
                ? "AI assistant is not configured"
                : statusCode === 504
                    ? "AI assistant timed out. Please try again."
                    : statusCode === 429
                        ? "AI assistant is busy. Please try again shortly."
                        : "AI assistant is temporarily unavailable";

        return res.status(statusCode).json({
            success: false,
            message
        });
    }
};

module.exports = {
    sendMessage
};
