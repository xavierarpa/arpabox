/** Dashboard API — aggregated summary from latest backtests. */
import { Hono } from 'hono';
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { getSettings } from '../config.js';
const dashboard = new Hono();
function logsBase() {
    const s = getSettings();
    const base = s.arpaboxConfig.logs?.base_dir ?? 'logs';
    return resolve(s.workspaceRoot, base);
}
function readJson(path) {
    if (!existsSync(path))
        return null;
    try {
        return JSON.parse(readFileSync(path, 'utf-8'));
    }
    catch {
        return null;
    }
}
dashboard.get('/dashboard/summary', (c) => {
    const logsRoot = logsBase();
    const recentRuns = [];
    let totalRuns = 0, totalTrades = 0, totalWins = 0, totalLosses = 0, totalPnl = 0;
    let bestRun = null;
    let worstRun = null;
    const platforms = {};
    if (!existsSync(logsRoot))
        return c.json({ kpi: { total_runs: 0 }, recent_runs: [], platforms: {} });
    for (const platformName of readdirSync(logsRoot).sort()) {
        const pDir = resolve(logsRoot, platformName);
        if (!statSync(pDir).isDirectory())
            continue;
        const pStats = { runs: 0, trades: 0, net_pnl: 0 };
        const btDir = resolve(pDir, 'backtest');
        if (!existsSync(btDir) || !statSync(btDir).isDirectory()) {
            platforms[platformName] = pStats;
            continue;
        }
        for (const runName of readdirSync(btDir).sort().reverse()) {
            const runDir = resolve(btDir, runName);
            if (!statSync(runDir).isDirectory())
                continue;
            const summary = readJson(resolve(runDir, 'summary.json'));
            if (!summary)
                continue;
            const metrics = (summary.metrics ?? {});
            const runPnl = metrics.net_pnl ?? 0;
            const runTrades = metrics.total_trades ?? 0;
            const runWins = metrics.wins ?? 0;
            const runLosses = metrics.losses ?? 0;
            const runEntry = {
                id: runName, platform: platformName,
                period: summary.period ?? '', instruments: summary.instruments ?? 0,
                total_trades: runTrades, win_rate: metrics.win_rate ?? 0,
                net_pnl: runPnl, profit_factor: metrics.profit_factor ?? 0,
                initial_capital: summary.total_initial_capital ?? 0,
                final_equity: summary.total_final_equity ?? 0,
                sharpe: metrics.avg_sharpe_ratio ?? 0,
            };
            totalRuns++;
            totalTrades += runTrades;
            totalWins += runWins;
            totalLosses += runLosses;
            totalPnl += runPnl;
            pStats.runs++;
            pStats.trades += runTrades;
            pStats.net_pnl += runPnl;
            if (!bestRun || runPnl > bestRun.net_pnl)
                bestRun = runEntry;
            if (!worstRun || runPnl < worstRun.net_pnl)
                worstRun = runEntry;
            if (recentRuns.length < 10)
                recentRuns.push(runEntry);
        }
        platforms[platformName] = pStats;
    }
    return c.json({
        kpi: {
            total_runs: totalRuns, total_trades: totalTrades,
            total_wins: totalWins, total_losses: totalLosses,
            overall_win_rate: totalTrades > 0 ? totalWins / totalTrades : 0,
            total_pnl: totalPnl,
        },
        best_run: bestRun, worst_run: worstRun, recent_runs: recentRuns, platforms,
    });
});
export default dashboard;
