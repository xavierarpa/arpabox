/**
 * Sliding-window rate limiter for API compliance.
 *
 * eToro limits: GET 60/60s, POST/DELETE 20/60s
 */
export declare class RateLimiter {
    private maxRequests;
    private windowMs;
    private timestamps;
    constructor(maxRequests: number, windowSeconds?: number);
    acquire(): Promise<void>;
}
