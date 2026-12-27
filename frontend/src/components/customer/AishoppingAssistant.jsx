
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { sendAIChatMessage } from "../../service/aiService";
import { getProductImageUrl } from "../../service/imageUrl";
import "./AIShoppingAssistant.css";

const AIShoppingAssistant = () => {
    const navigate = useNavigate();

    const [isOpen, setIsOpen] = useState(false);
    const [message, setMessage] = useState("");
    const [isLoading, setIsLoading] = useState(false);

    const [messages, setMessages] = useState([
        {
            role: "assistant",
            text: "Hi! I'm your AI shopping assistant. What are you looking for today?",
            products: []
        }
    ]);

    const handleSendMessage = async (event) => {
        event.preventDefault();

        const userMessage = message.trim();

        if (!userMessage || isLoading) {
            return;
        }

        setMessages((previousMessages) => [
            ...previousMessages,
            {
                role: "user",
                text: userMessage,
                products: []
            }
        ]);

        setMessage("");
        setIsLoading(true);

        try {
            const response = await sendAIChatMessage(userMessage);

            if (!response.success) {
                throw new Error(
                    response.message || "Unable to get AI response"
                );
            }

            setMessages((previousMessages) => [
                ...previousMessages,
                {
                    role: "assistant",
                    text: response.reply || "I couldn't generate a response.",
                    products: Array.isArray(response.products)
                        ? response.products
                        : []
                }
            ]);
        } catch (error) {
            console.error("AI Chat Error:", error);

            setMessages((previousMessages) => [
                ...previousMessages,
                {
                    role: "assistant",
                    text: error.response?.data?.message ||
                        "Sorry, something went wrong. Please try again.",
                    products: []
                }
            ]);
        } finally {
            setIsLoading(false);
        }
    };

    const openProduct = (productId) => {
        navigate(`/customer/product/${productId}`);
        setIsOpen(false);
    };

    const formatPrice = (price) => {
        const numericPrice = Number(price);

        if (!Number.isFinite(numericPrice)) {
            return "Price unavailable";
        }

        return `₹${numericPrice.toLocaleString("en-IN")}`;
    };

    return (
        <div className="ai-assistant-container">

            {/* Floating Assistant Button */}
            <button
                type="button"
                className="ai-assistant-toggle"
                onClick={() => setIsOpen((previous) => !previous)}
                aria-label={isOpen ? "Close AI assistant" : "Open AI assistant"}
            >
                {isOpen ? "✕" : "✦"}
            </button>

            {/* Chat Window */}
            {isOpen && (
                <section className="ai-chat-window">

                    <header className="ai-chat-header">
                        <div>
                            <h3>AI Shopping Assistant</h3>
                            <span>Ask me anything about our products</span>
                        </div>

                        <button
                            type="button"
                            onClick={() => setIsOpen(false)}
                            aria-label="Close chat"
                        >
                            ✕
                        </button>
                    </header>

                    {/* Messages */}
                    <div className="ai-chat-messages">

                        {messages.map((chat, index) => (
                            <div
                                key={index}
                                className={`ai-message ${chat.role}`}
                            >
                                <div className="ai-message-text">
                                    {chat.text}
                                </div>

                                {/* Real products from backend */}
                                {chat.products.length > 0 && (
                                    <div className="ai-product-list">

                                        {chat.products.map((product) => {
                                            const imageUrl =
                                                getProductImageUrl(product.image);

                                            return (
                                                <article
                                                    key={product.productId}
                                                    className="ai-product-card"
                                                >
                                                    {imageUrl ? (
                                                        <img
                                                            src={imageUrl}
                                                            alt={product.productName}
                                                        />
                                                    ) : (
                                                        <div className="ai-product-no-image">
                                                            No image available
                                                        </div>
                                                    )}

                                                    <div className="ai-product-info">
                                                        <h4>{product.productName}</h4>

                                                        <p className="ai-product-price">
                                                            {formatPrice(product.price)}
                                                        </p>

                                                        <p className="ai-product-stock">
                                                            {Number(product.quantity) > 0
                                                                ? `In stock: ${product.quantity}`
                                                                : "Out of stock"}
                                                        </p>

                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                openProduct(product.productId)
                                                            }
                                                        >
                                                            View Product
                                                        </button>
                                                    </div>
                                                </article>
                                            );
                                        })}

                                    </div>
                                )}
                            </div>
                        ))}

                        {isLoading && (
                            <div className="ai-message assistant">
                                <div className="ai-message-text">
                                    Searching for you...
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Message Input */}
                    <form
                        className="ai-chat-input"
                        onSubmit={handleSendMessage}
                    >
                        <input
                            type="text"
                            value={message}
                            onChange={(event) => setMessage(event.target.value)}
                            placeholder="Ask about products..."
                            disabled={isLoading}
                        />

                        <button
                            type="submit"
                            disabled={!message.trim() || isLoading}
                        >
                            Send
                        </button>
                    </form>

                </section>
            )}
        </div>
    );
};

export default AIShoppingAssistant;
