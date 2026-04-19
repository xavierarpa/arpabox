/**
 * Download candles from MT5 via the bridge for backtesting.
 */
import type { Candle } from '@arpabox/core';
import type { MT5BridgeClient } from '../lib/mt5-bridge.js';
export declare function downloadCandles(client: MT5BridgeClient, symbol: string, timeframe?: string, count?: number): Promise<Candle[]>;
//# sourceMappingURL=data-downloader.d.ts.map