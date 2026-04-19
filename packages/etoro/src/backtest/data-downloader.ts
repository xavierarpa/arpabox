/**
 * Download historical candle data from eToro for backtesting.
 */

import type { EtoroClient } from '../lib/client.js';

export async function downloadCandles(
  client: EtoroClient,
  instrumentId: number,
  period = 'OneDay',
  count = 1000,
): Promise<Record<string, unknown>[]> {
  const data = await client.getCandles(instrumentId, 'desc', period, count);
  const outer = (data.candles ?? []) as Array<Record<string, unknown>>;
  if (outer.length > 0 && typeof outer[0] === 'object' && 'candles' in outer[0]) {
    return outer[0].candles as Record<string, unknown>[];
  }
  return outer;
}
