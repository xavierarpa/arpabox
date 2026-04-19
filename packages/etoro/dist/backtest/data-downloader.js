/**
 * Download historical candle data from eToro for backtesting.
 */
export async function downloadCandles(client, instrumentId, period = 'OneDay', count = 1000) {
    const data = await client.getCandles(instrumentId, 'desc', period, count);
    const outer = (data.candles ?? []);
    if (outer.length > 0 && typeof outer[0] === 'object' && 'candles' in outer[0]) {
        return outer[0].candles;
    }
    return outer;
}
