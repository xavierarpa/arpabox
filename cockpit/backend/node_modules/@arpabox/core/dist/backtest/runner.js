/**
 * Shared backtest runner — platform-agnostic orchestration.
 * Platforms call `runBacktestPipeline()` after fetching candles.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { generateReport, generateConsolidatedReport } from './report.js';
function tradeRawPnl(t) {
    if (t.exitPrice === null)
        return 0;
    const sign = t.direction === 'LONG' ? 1 : -1;
    return (t.exitPrice - t.entryPrice) * sign;
}
function calcMaxDd(equityCurve) {
    if (!equityCurve.length)
        return 'N/A';
    let peak = equityCurve[0];
    let maxDd = 0;
    for (const val of equityCurve) {
        if (val > peak)
            peak = val;
        const dd = peak > 0 ? (peak - val) / peak : 0;
        if (dd > maxDd)
            maxDd = dd;
    }
    return `${(maxDd * 100).toFixed(1)}%`;
}
function saveCandlesForViz(candles, symbolDir) {
    mkdirSync(symbolDir, { recursive: true });
    const data = candles.map(c => ({
        t: c.timestamp, o: c.open, h: c.high, l: c.low, c: c.close, v: c.volume,
    }));
    writeFileSync(join(symbolDir, 'candles.json'), JSON.stringify(data));
}
/**
 * Run backtest engine on pre-fetched candles, generate reports.
 * Returns the path to the consolidated summary.json.
 */
export function runBacktestPipeline(opts) {
    const { instrumentsCandles, instrumentsConfig, strategy, backtest, runDir, period, count, runStrategy, } = opts;
    mkdirSync(runDir, { recursive: true });
    const numInstruments = Object.keys(instrumentsCandles).length;
    const capitalPerInstrument = numInstruments
        ? Math.round(backtest.initial_capital / numInstruments * 100) / 100
        : backtest.initial_capital;
    for (const [symbol, candles] of Object.entries(instrumentsCandles)) {
        const instrCfg = instrumentsConfig[symbol] ?? {};
        const pv = instrCfg['point_value'] ?? 1.0;
        saveCandlesForViz(candles, join(runDir, symbol));
        const result = runStrategy(candles, capitalPerInstrument, pv, strategy.risk_pct);
        const out = join(runDir, symbol);
        generateReport(result, out, backtest.monte_carlo_iterations);
    }
    return generateConsolidatedReport(runDir, period, count);
}
//# sourceMappingURL=runner.js.map