/**
 * Yahoo Finance data — symbol mapping and point values.
 *
 * NOTE: Actual data fetching requires `yahoo-finance2` npm package.
 * This module provides the mapping tables and interfaces.
 * The fetch implementation will be added when the package is integrated.
 */
export declare const SYMBOL_MAP: Record<string, string>;
export declare const POINT_VALUES: Record<string, number>;
export declare const DEFAULT_WATCHLIST: string[];
export declare function resolveTicker(symbol: string): string;
export declare function getPointValue(ticker: string): number;
//# sourceMappingURL=yahoo.d.ts.map