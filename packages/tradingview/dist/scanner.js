/**
 * Scanner — screen multiple symbols for active signals and trends.
 */
import { DEFAULT_WATCHLIST } from '@arpabox/core';
import { analyze } from './analyzer.js';
import { loadConfig } from './config.js';
export async function scan(opts) {
    const config = opts.cfg ?? loadConfig();
    const symbols = opts.symbols ?? DEFAULT_WATCHLIST;
    const period = opts.period ?? '5y';
    let results = [];
    for (const sym of symbols) {
        try {
            results.push(await analyze(sym, opts.runPine, period, config));
        }
        catch {
            // skip failed symbols
        }
    }
    if (opts.onlySignals) {
        results = results.filter((r) => r.signal != null);
    }
    if (opts.onlyTrend) {
        results = results.filter((r) => r.trend === opts.onlyTrend);
    }
    return results;
}
export function scanReport(results) {
    if (results.length === 0)
        return 'No results.';
    const header = 'Symbol       | Trend     | Signal | Price     | MA500     | Box';
    const sep = '-------------|-----------|--------|-----------|-----------|------------';
    const lines = [header, sep];
    for (const r of results) {
        const trend = r.trend === 'BULLISH' ? '🟢 BULL' : r.trend === 'BEARISH' ? '🔴 BEAR' : '⚪ —';
        const sig = r.signal != null ? '⚡' : ' ';
        const price = r.lastPrice?.toFixed(2) ?? '—';
        const ma = r.ma500Value?.toFixed(2) ?? '—';
        const box = r.activeBox
            ? `${r.activeBox.bottom.toFixed(2)}–${r.activeBox.top.toFixed(2)}`
            : '—';
        lines.push(`${(r.symbol ?? '???').padEnd(13)}| ${trend.padEnd(10)}| ${sig.padEnd(7)}| ${price.padStart(9)} | ${ma.padStart(9)} | ${box}`);
    }
    return lines.join('\n');
}
//# sourceMappingURL=scanner.js.map