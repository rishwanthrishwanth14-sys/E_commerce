const express = require("express");
const router = express.Router();

const { getProductReviewSummary } = require("../controllers/aiController");
const { createRateLimiter } = require("../middleware/aiRateLimitMiddleware");

const reviewSummaryLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 20,
    keyPrefix: "ai-review-summary",
    message: "Too many review summary requests. Please try again shortly."
});

// Generate an AI summary for a product's customer reviews
router.get(
    "/products/:productId/review-summary",
    reviewSummaryLimiter,
    getProductReviewSummary
);

module.exports = router;
