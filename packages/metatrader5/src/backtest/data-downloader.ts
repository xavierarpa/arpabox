/**
 * Download candles from MT5 via the bridge for backtesting.
 */

import type { Candle } from '@arpabox/core';
import type { MT5BridgeClient } from '../lib/mt5-bridge.js';

export async function downloadCandles(
  client: MT5BridgeClient,
  symbol: string,
  timeframe = 'D1',
  count = 1000,
): Promise<Candle[]> {
  return client.getCandles(symbol, timeframe, count);
}
