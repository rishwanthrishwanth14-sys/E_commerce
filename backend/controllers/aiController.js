const { AIError, getTimeoutMs } = require("../config/aiConfig");
const aiModel = require("../models/aiModel");
const aiService = require("../services/aiService");

const DEFAULT_CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE_ENTRIES = 500;
const summaryCache = new Map();

const getCachedSummary = (productId, reviewCount) => {
    const cached = summaryCache.get(productId);
    if (!cached) {
        return null;
    }

    if (cached.expiresAt <= Date.now() || cached.reviewCount !== reviewCount) {
        summaryCache.delete(productId);
        return null;
    }

    return cached.summary;
};

const setCachedSummary = (productId, reviewCount, summary) => {
    if (summaryCache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = summaryCache.keys().next().value;
        if (oldestKey !== undefined) {
            summaryCache.delete(oldestKey);
        }
    }

    const ttlMs = getTimeoutMs("AI_REVIEW_CACHE_TTL_MS", DEFAULT_CACHE_TTL_MS);
    summaryCache.set(productId, {
        summary,
        reviewCount,
        expiresAt: Date.now() + ttlMs
    });
};

const getProductReviewSummary = async (req, res) => {
    try {
        const productId = Number(req.params.productId);

        // Validate product ID
        if (!Number.isInteger(productId) || productId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid product ID"
            });
        }

        // Step 1: Fetch real reviews from MySQL
        const reviews = await aiModel.getReviewsForAI(productId);

        if (reviews.length === 0) {
            return res.status(404).json({
                success: false,
                message: "No reviews found for this product"
            });
        }

        // Step 2: Serve cached summary if still valid and review count matches
        const cachedSummary = getCachedSummary(productId, reviews.length);
        if (cachedSummary) {
            return res.status(200).json({
                success: true,
                productId,
                reviewCount: reviews.length,
                cached: true,
                summary: cachedSummary
            });
        }

        // Step 3: Generate summary via configured AI provider (Gemini or Ollama)
        const summary = await aiService.generateReviewSummary(reviews);
        setCachedSummary(productId, reviews.length, summary);

        // Step 4: Return the AI result
        return res.status(200).json({
            success: true,
            productId,
            reviewCount: reviews.length,
            cached: false,
            summary
        });

    } catch (error) {
        console.error("AI review summary error:", error.message);

        const statusCode = error instanceof AIError ? error.statusCode : 500;
        const message =
            statusCode === 503
                ? "AI review summary is not configured"
                : statusCode === 504
                    ? "AI review summary timed out. Please try again."
                    : statusCode === 429
                        ? "AI service is busy. Please try again shortly."
                        : "Failed to generate review summary";

        return res.status(statusCode).json({
            success: false,
            message
        });
    }
};

module.exports = {
    getProductReviewSummary
};
