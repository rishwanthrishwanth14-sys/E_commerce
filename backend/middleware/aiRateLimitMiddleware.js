const createRateLimiter = ({
    windowMs = 60 * 1000,
    max = 20,
    keyPrefix = "ai",
    message = "Too many AI requests. Please try again shortly."
} = {}) => {
    const hits = new Map();

    // Periodically prune expired buckets so memory stays bounded
    const cleanupInterval = setInterval(() => {
        const now = Date.now();
        for (const [key, entry] of hits.entries()) {
            if (entry.resetAt <= now) {
                hits.delete(key);
            }
        }
    }, Math.max(windowMs, 60 * 1000));

    if (typeof cleanupInterval.unref === "function") {
        cleanupInterval.unref();
    }

    return (req, res, next) => {
        const userKey = req.user?.customerId
            ? `customer:${req.user.customerId}`
            : req.user?.userId
                ? `user:${req.user.userId}`
                : req.ip || req.socket?.remoteAddress || "unknown";

        const key = `${keyPrefix}:${userKey}`;
        const now = Date.now();
        const existing = hits.get(key);

        if (!existing || existing.resetAt <= now) {
            hits.set(key, {
                count: 1,
                resetAt: now + windowMs
            });
            return next();
        }

        if (existing.count >= max) {
            const retryAfterSeconds = Math.max(
                1,
                Math.ceil((existing.resetAt - now) / 1000)
            );
            res.set("Retry-After", String(retryAfterSeconds));
            return res.status(429).json({
                success: false,
                message
            });
        }

        existing.count += 1;
        return next();
    };
};

module.exports = {
    createRateLimiter
};
