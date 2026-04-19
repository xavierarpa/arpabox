/**
 * Sliding-window rate limiter for API compliance.
 *
 * eToro limits: GET 60/60s, POST/DELETE 20/60s
 */
export class RateLimiter {
    maxRequests;
    windowMs;
    timestamps = [];
    constructor(maxRequests, windowSeconds = 60) {
        this.maxRequests = maxRequests;
        this.windowMs = windowSeconds * 1000;
    }
    async acquire() {
        const now = Date.now();
        // Purge expired
        while (this.timestamps.length > 0 && now - this.timestamps[0] >= this.windowMs) {
            this.timestamps.shift();
        }
        if (this.timestamps.length >= this.maxRequests) {
            const sleepFor = this.windowMs - (now - this.timestamps[0]);
            if (sleepFor > 0) {
                await new Promise(r => setTimeout(r, sleepFor));
            }
            this.timestamps.shift();
        }
        this.timestamps.push(Date.now());
    }
}
