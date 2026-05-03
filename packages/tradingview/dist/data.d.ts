/**
 * Yahoo Finance data fetching — direct REST API for historical, yahoo-finance2 for quotes.
 */
import { resolveTicker, getPointValue, DEFAULT_WATCHLIST, type Candle } from '@arpabox/core';
export { resolveTicker, getPointValue, DEFAULT_WATCHLIST };
export declare function fetchCandles(symbol: string, period?: string, interval?: string): Promise<Candle[]>;
export declare function fetchCandlesCount(symbol: string, count?: number, interval?: string): Promise<Candle[]>;
export declare function fetchCandlesRange(symbol: string, start: string, end: string, interval?: string): Promise<Candle[]>;
export declare function getLatestPrice(symbol: string): Promise<{
    price: number;
    change: number;
    changePct: number;
    dayHigh: number;
    dayLow: number;
    fiftyTwoWeekHigh: number;
    fiftyTwoWeekLow: number;
}>;
export declare function resampleTo4h(candles: Candle[]): Candle[];
//# sourceMappingURL=data.d.ts.map