/** Shared candle parsing and persistence utilities. */
import type { Candle } from '../strategy/types.js';
/**
 * Convert raw API dicts into Candle objects.
 * Handles multiple key conventions (lowercase, capitalised, eToro-style).
 */
export declare function parseCandles(raw: Record<string, unknown>[]): Candle[];
export declare function saveCandles(candlesRaw: Record<string, unknown>[], path: string): void;
export declare function loadCandles(path: string): Record<string, unknown>[];
//# sourceMappingURL=candle-parser.d.ts.map