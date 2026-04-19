/**
 * Analyze one or multiple symbols using ArpaBox core engines.
 */
import { analyzeCandles, } from '@arpabox/core';
import { fetchCandles } from './data.js';
import { loadConfig } from './config.js';
export async function analyze(symbol, runPine, period = '5y', cfg) {
    const config = cfg ?? loadConfig();
    const candles = await fetchCandles(symbol, period, '1d');
    return analyzeCandles(symbol, candles, runPine, config.strategy);
}
export async function analyzeMulti(symbols, runPine, period = '5y', cfg) {
    const config = cfg ?? loadConfig();
    const results = [];
    for (const sym of symbols) {
        try {
            results.push(await analyze(sym, runPine, period, config));
        }
        catch (err) {
            console.error(`[${sym}] analysis failed: ${err}`);
        }
    }
    return results;
}
//# sourceMappingURL=analyzer.js.map