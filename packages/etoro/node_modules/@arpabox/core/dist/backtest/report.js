/** Generate backtest summary as JSON + JSONL. */
import { writeFileSync, readFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { computeMetrics } from './metrics.js';
import { monteCarloEquity } from './monte-carlo.js';
function serializeTrade(t) {
    return {
        dir: t.direction,
        entry: t.entryPrice,
        exit: t.exitPrice,
        t_in: t.entryTime,
        t_out: t.exitTime,
        reason: t.exitReason,
        sl: t.sl.map(m => ({ t: m.t, p: m.p })),
        tp: t.tp.map(m => ({ t: m.t, p: m.p })),
    };
}
function deriveTradeStats(trades) {
    let beCount = 0;
    let trailCount = 0;
    for (const t of trades) {
        const slList = (t['sl'] ?? []);
        if (slList.length > 1) {
            trailCount++;
            const entry = t['entry'];
            if (slList.slice(1).some(m => Math.abs(m.p - entry) < 1e-8)) {
                beCount++;
            }
        }
    }
    return { sl_moved_to_be: beCount, sl_trailed: trailCount };
}
function deriveRunDateRange(runDir) {
    let dateStart = null;
    let dateEnd = null;
    for (const child of readdirSync(runDir, { withFileTypes: true })) {
        if (!child.isDirectory())
            continue;
        const candlesFile = join(runDir, child.name, 'candles.json');
        if (!existsSync(candlesFile))
            continue;
        const candles = JSON.parse(readFileSync(candlesFile, 'utf-8'));
        const first = candles[0]?.t;
        const last = candles[candles.length - 1]?.t;
        if (typeof first === 'string' && (!dateStart || first < dateStart))
            dateStart = first;
        if (typeof last === 'string' && (!dateEnd || last > dateEnd))
            dateEnd = last;
    }
    return {
        ...(dateStart ? { date_start: dateStart } : {}),
        ...(dateEnd ? { date_end: dateEnd } : {}),
    };
}
export function generateReport(result, outputDir, mcIterations = 10_000) {
    mkdirSync(outputDir, { recursive: true });
    // Derive PnL from source fields
    const pnls = result.trades.map(t => {
        if (t.exitPrice !== null && t.sl.length) {
            const dirSign = t.direction === 'LONG' ? 1 : -1;
            const risk = Math.abs(t.entryPrice - t.sl[0].p);
            const lot = risk > 0 ? (result.initialCapital * 0.01 / risk) : 0;
            return (t.exitPrice - t.entryPrice) * dirSign * lot;
        }
        return 0;
    });
    const metrics = computeMetrics(pnls, result.equityCurve, result.initialCapital);
    const mc = monteCarloEquity(pnls, result.initialCapital, mcIterations);
    // JSONL trade log
    const tradeRows = [];
    const tradesPath = join(outputDir, 'trades.jsonl');
    const lines = [];
    for (const t of result.trades) {
        const row = serializeTrade(t);
        tradeRows.push(row);
        lines.push(JSON.stringify(row));
    }
    writeFileSync(tradesPath, lines.join('\n') + '\n');
    // Summary JSON
    const tradeStats = deriveTradeStats(tradeRows);
    const summary = {
        metrics,
        monte_carlo: mc,
        initial_capital: result.initialCapital,
        final_equity: result.equityCurve.length
            ? result.equityCurve[result.equityCurve.length - 1]
            : result.initialCapital,
        trade_stats: tradeStats,
    };
    const summaryPath = join(outputDir, 'summary.json');
    writeFileSync(summaryPath, JSON.stringify(summary, null, 2));
    return summaryPath;
}
// ---------------------------------------------------------------------------
// Consolidated report across all instruments
// ---------------------------------------------------------------------------
export function generateConsolidatedReport(runDir, period, count) {
    const summaries = [];
    if (!existsSync(runDir))
        return join(runDir, 'summary.json');
    for (const child of readdirSync(runDir, { withFileTypes: true })) {
        if (!child.isDirectory())
            continue;
        const summaryFile = join(runDir, child.name, 'summary.json');
        if (existsSync(summaryFile)) {
            summaries.push([child.name, JSON.parse(readFileSync(summaryFile, 'utf-8'))]);
        }
    }
    if (!summaries.length)
        return join(runDir, 'summary.json');
    // Collect all trades
    const allTrades = [];
    for (const [sym] of summaries) {
        const tradesFile = join(runDir, sym, 'trades.jsonl');
        if (existsSync(tradesFile)) {
            for (const line of readFileSync(tradesFile, 'utf-8').split('\n')) {
                if (!line.trim())
                    continue;
                const trade = JSON.parse(line);
                trade['symbol'] = sym;
                allTrades.push(trade);
            }
        }
    }
    allTrades.sort((a, b) => String(a['t_in'] ?? '').localeCompare(String(b['t_in'] ?? '')));
    // Aggregate metrics
    const totalTrades = summaries.reduce((s, [, d]) => s + (d['metrics']?.totalTrades ?? d['metrics']?.total_trades ?? 0), 0);
    const totalWins = summaries.reduce((s, [, d]) => s + (d['metrics']?.wins ?? 0), 0);
    const totalLosses = summaries.reduce((s, [, d]) => s + (d['metrics']?.losses ?? 0), 0);
    const totalPnl = summaries.reduce((s, [, d]) => s + (d['metrics']?.netPnl ?? d['metrics']?.net_pnl ?? 0), 0);
    const overallWr = totalTrades ? totalWins / totalTrades : 0;
    const capital = summaries[0][1]['initial_capital'] ?? 10_000;
    const totalCapital = capital * summaries.length;
    const totalFinalEquity = summaries.reduce((s, [, d]) => s + (d['final_equity'] ?? capital), 0);
    // Per-trade PnLs for aggregate metrics
    const allPnls = allTrades.map(t => {
        const slList = (t['sl'] ?? []);
        const entry = (t['entry'] ?? 0);
        const exitP = t['exit'];
        if (exitP !== null && exitP !== undefined && slList.length) {
            const d = t['dir'] === 'LONG' ? 1 : -1;
            const risk = Math.abs(entry - (slList[0]?.p ?? entry));
            const lot = risk > 0 ? (capital * 0.01 / risk) : 0;
            return (exitP - entry) * d * lot;
        }
        return 0;
    });
    const winPnls = allPnls.filter(p => p > 0);
    const lossPnls = allPnls.filter(p => p <= 0);
    const avgWin = winPnls.length ? winPnls.reduce((a, b) => a + b, 0) / winPnls.length : 0;
    const avgLoss = lossPnls.length ? lossPnls.reduce((a, b) => a + b, 0) / lossPnls.length : 0;
    const grossProfit = winPnls.reduce((a, b) => a + b, 0);
    const grossLoss = Math.abs(lossPnls.reduce((a, b) => a + b, 0));
    const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : Infinity;
    const expectancy = totalTrades ? (overallWr * avgWin) + ((1 - overallWr) * avgLoss) : 0;
    let kelly = 0;
    if (avgLoss !== 0) {
        const wlRatio = avgWin / Math.abs(avgLoss);
        kelly = wlRatio > 0 ? overallWr - (1 - overallWr) / wlRatio : 0;
    }
    kelly = Math.max(0, kelly);
    const maxDdPcts = summaries
        .filter(([, d]) => (d['metrics']?.totalTrades ?? d['metrics']?.total_trades ?? 0) > 0)
        .map(([, d]) => d['metrics']?.maxDrawdownPct ?? d['metrics']?.max_drawdown_pct ?? 0);
    const worstDd = maxDdPcts.length ? Math.max(...maxDdPcts) : 0;
    const sharpeVals = summaries
        .filter(([, d]) => (d['metrics']?.totalTrades ?? d['metrics']?.total_trades ?? 0) > 0)
        .map(([, d]) => d['metrics']?.sharpeRatio ?? d['metrics']?.sharpe_ratio ?? 0);
    const avgSharpe = sharpeVals.length ? sharpeVals.reduce((a, b) => a + b, 0) / sharpeVals.length : 0;
    // Aggregate trade stats
    const beCount = summaries.reduce((s, [, d]) => s + (d['trade_stats']?.sl_moved_to_be ?? 0), 0);
    const trailCount = summaries.reduce((s, [, d]) => s + (d['trade_stats']?.sl_trailed ?? 0), 0);
    const dateRange = deriveRunDateRange(runDir);
    const consolidated = {
        instruments: summaries.length,
        period,
        candles: count,
        initial_capital_per_instrument: capital,
        total_initial_capital: totalCapital,
        total_final_equity: Math.round(totalFinalEquity * 100) / 100,
        metrics: {
            total_trades: totalTrades,
            wins: totalWins,
            losses: totalLosses,
            win_rate: Math.round(overallWr * 10000) / 10000,
            avg_win: Math.round(avgWin * 100) / 100,
            avg_loss: Math.round(avgLoss * 100) / 100,
            profit_factor: profitFactor === Infinity ? 'Infinity' : profitFactor,
            expectancy: Math.round(expectancy * 100) / 100,
            kelly_fraction: Math.round(kelly * 10000) / 10000,
            net_pnl: Math.round(totalPnl * 100) / 100,
            worst_instrument_drawdown_pct: Math.round(worstDd * 10000) / 10000,
            avg_sharpe_ratio: Math.round(avgSharpe * 100) / 100,
        },
        trade_stats: { sl_moved_to_be: beCount, sl_trailed: trailCount },
        ...dateRange,
    };
    const outPath = join(runDir, 'summary.json');
    writeFileSync(outPath, JSON.stringify(consolidated, null, 2));
    return outPath;
}
//# sourceMappingURL=report.js.map