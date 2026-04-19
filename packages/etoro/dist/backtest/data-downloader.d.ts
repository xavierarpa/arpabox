/**
 * Download historical candle data from eToro for backtesting.
 */
import type { EtoroClient } from '../lib/client.js';
export declare function downloadCandles(client: EtoroClient, instrumentId: number, period?: string, count?: number): Promise<Record<string, unknown>[]>;
