/**
 * Download candles from MT5 via the bridge for backtesting.
 */
export async function downloadCandles(client, symbol, timeframe = 'D1', count = 1000) {
    return client.getCandles(symbol, timeframe, count);
}
//# sourceMappingURL=data-downloader.js.map