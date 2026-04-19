/** Cache downloaded candle data to avoid redundant API calls. */
export declare class CandleCache {
    private cacheDir;
    constructor(cacheDir: string);
    get(symbol: string, period: string, count: number): Record<string, unknown>[] | null;
    put(symbol: string, period: string, candlesRaw: Record<string, unknown>[]): void;
    clean(): number;
    cleanExpired(): number;
    private path;
}
//# sourceMappingURL=candle-cache.d.ts.map