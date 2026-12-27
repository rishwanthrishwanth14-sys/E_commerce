
const {
    runProductSearch
} = require("../services/aiProducrToolService");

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

        // Identify logged-in user
        const userRole =
            req.user.role === "customer"
                ? "customer"
                : "admin";

        // Define available AI tools
        const tools = [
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
                                description:
                                    "Product name or keyword to search for"
                            },
                            maxPrice: {
                                type: "number",
                                description:
                                    "Maximum product price"
                            },
                            inStock: {
                                type: "boolean",
                                description:
                                    "Set true to show only products currently in stock"
                            },
                            limit: {
                                type: "integer",
                                description:
                                    "Maximum number of products to return. Between 1 and 10."
                            }
                        },
                        required: []
                    }
                }
            }
        ];

        // Give Qwen instructions
        const messages = [
            {
                role: "system",
                content: `
            You are an e-commerce AI shopping assistant.

            The logged-in user role is: ${userRole}.

            Help customers find and understand products.

            PRODUCT SEARCH RULES:

            1. When customers ask to find products, always use
               the search_products tool.

            2. Use only actual products returned by the database.

            3. Never invent product names, prices, quantities,
               or availability.

            4. Show the actual database price without changing
               its value or currency.

            5. Never generate image URLs or Markdown image links.

            6. Use the image field only if the database provides
               an actual image path.

            7. If fewer products are returned than requested,
               explain that only those matching products were found.

            8. Keep answers simple and helpful.
        `
            },
            {
                role: "user",
                content: message.trim()
            }
        ];
        let products = [];
        // Allow Qwen a maximum of 3 tool-calling rounds
        const maxToolRounds = 3;

        for (let round = 0; round < maxToolRounds; round++) {

            // Send conversation and available tools to Ollama
            const ollamaResponse = await fetch(
                `${process.env.OLLAMA_BASE_URL}/api/chat`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        model: process.env.OLLAMA_MODEL,
                        messages,
                        tools,
                        stream: false
                    }),
                    signal: AbortSignal.timeout(60000)
                }
            );

            if (!ollamaResponse.ok) {
                throw new Error(
                    `Ollama returned status ${ollamaResponse.status}`
                );
            }

            const data = await ollamaResponse.json();
            console.log(
                "QWEN RESPONSE:",
                JSON.stringify(data.message, null, 2)
            );

            const aiMessage = data.message;

            if (!aiMessage) {
                throw new Error("Empty response from AI model");
            }

            // Check whether Qwen requested a tool
            const toolCalls = aiMessage.tool_calls || [];

            // If no tool is requested, return the AI response
            if (toolCalls.length === 0) {

                if (
                    typeof aiMessage.content !== "string" ||
                    !aiMessage.content.trim()
                ) {
                    throw new Error("Empty response from AI model");
                }

                return res.status(200).json({
                    success: true,
                    userRole,
                    reply: aiMessage.content,
                    products
                });
            }

            // Add Qwen's tool request to conversation history
            messages.push(aiMessage);

            // Execute requested tools
            for (const toolCall of toolCalls) {

                const functionName =
                    toolCall.function?.name;

                let args = toolCall.function?.arguments || {};

                // Handle arguments if returned as JSON string
                if (typeof args === "string") {
                    args = JSON.parse(args);
                }

                let toolResult;

                // Only allow tools defined by our backend
                if (functionName === "search_products") {

                    toolResult = await runProductSearch(args);
                    if (toolResult.success) {
                        products = toolResult.products;
                    }

                } else {

                    toolResult = {
                        success: false,
                        message: "Unknown tool requested"
                    };
                }

                // Send tool result back to Qwen
                messages.push({
                    role: "tool",
                    tool_name: functionName,
                    content: JSON.stringify(toolResult)
                });
            }
        }

        throw new Error("AI tool-calling limit reached");

    } catch (error) {
        console.error("AI Chat Error:", error.message);

        return res.status(500).json({
            success: false,
            message: "AI assistant is temporarily unavailable"
        });
    }
};

module.exports = {
    sendMessage
};
