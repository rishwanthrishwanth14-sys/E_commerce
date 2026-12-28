const express = require("express");
const router = express.Router();

const { authenticate } = require("../middleware/authMiddleware");
const { allowAIChat } = require("../middleware/aiChatAccessMiddleware");
const { createRateLimiter } = require("../middleware/aiRateLimitMiddleware");
const { sendMessage } = require("../controllers/aiChatController");

const aiChatLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 15,
    keyPrefix: "ai-chat",
    message: "Too many chat messages. Please wait a moment and try again."
});

router.post(
    "/",
    authenticate,
    allowAIChat,
    aiChatLimiter,
    sendMessage
);

module.exports = router;
