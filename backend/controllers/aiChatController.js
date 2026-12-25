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

        // Send message to Ollama
        const ollamaResponse = await fetch(
            `${process.env.OLLAMA_BASE_URL}/api/chat`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    model: process.env.OLLAMA_MODEL,
                    messages: [
                        {
                            role: "user",
                            content: message.trim()
                        }
                    ],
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

        const aiMessage = data.message?.content;

        if (!aiMessage) {
            throw new Error("Empty response from AI model");
        }

        return res.status(200).json({
            success: true,
            userRole,
            reply: aiMessage
        });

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