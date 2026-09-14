/** Operational dashboard, plus the legacy backtest summary API. */
import { Hono } from 'hono';
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { getSettings } from '../config.js';
import { loadMergedWorkspaceConfig } from '../config-files.js';
import { listOperateSessions } from './operate.js';
import { listChannels, listFeed, unreadCount } from '../alerts/index.js';
const dashboard = new Hono();
const ACTIVE_STATUSES = new Set(['starting', 'running', 'paused', 'stopping']);
const QUOTE_STALE_MS = 30_000;
export function buildOperationsDashboard(accounts, sessions, channels, feed, unread, now = Date.now()) {
    const accountMap = new Map(accounts.map(account => [account.id, account]));
    const sessionRows = sessions.map(session => {
        const account = accountMap.get(session.accountId);
        const platform = session.platform ?? account?.platform ?? 'unknown';
        const environment = session.environment ?? account?.environment ?? 'unknown';
        const active = ACTIVE_STATUSES.has(session.status);
        const interrupted = session.lastError?.code === 'cockpit-restart';
        const quoteState = !active ? 'inactive'
            : !session.lastTickAt ? 'waiting'
                : now - session.lastTickAt > QUOTE_STALE_MS ? 'stale' : 'recent';
        const issues = [];
        if (interrupted)
            issues.push('Interrupted by a backend restart. Broker positions may still be open.');
        else if (session.lastError)
            issues.push(session.lastError.message);
        else if (session.status === 'error')
            issues.push('Session failed without a recorded error message.');
        if (session.reconciliationRequired)
            issues.push('Broker exposure must be reconciled in Operate before another session can start.');
        if (active && !account)
            issues.push('The configured account is missing.');
        if (active && account && !account.enabled)
            issues.push('The account is disabled.');
        if (active && account?.externalEaActive)
            issues.push('An external EA is configured on this account.');
        if (active && platform !== 'mt5')
            issues.push('Autonomous execution is not supported for this platform.');
        if (active && account && (platform !== account.platform || environment !== account.environment)) {
            issues.push('Account platform or environment no longer matches this session.');
        }
        if (session.status === 'running' && quoteState === 'stale')
            issues.push('No quote received in the last 30 seconds. Check the market and connection.');
        if (session.status === 'running' && quoteState === 'waiting')
            issues.push('No quote has been received.');
        if (active && session.strategyDrift)
            issues.push('The Pine source changed after this session started.');
        return {
            id: session.id,
            accountId: session.accountId,
            accountLabel: account?.label || session.accountId,
            platform,
            environment,
            status: session.status,
            active,
            interrupted,
            strategyFile: session.strategyFile,
            instruments: session.instruments,
            timeframe: session.timeframe ?? 'M5',
            startedAt: session.startedAt,
            stoppedAt: session.stoppedAt,
            lastTickAt: session.lastTickAt,
            quoteState,
            issues,
        };
    }).sort((a, b) => Number(b.issues.length > 0) - Number(a.issues.length > 0)
        || Number(b.active) - Number(a.active)
        || (b.startedAt ?? '').localeCompare(a.startedAt ?? ''));
    const externalChannels = channels.filter(channel => channel.type !== 'inapp');
    return {
        generatedAt: new Date(now).toISOString(),
        counts: {
            accounts: accounts.length,
            enabledAccounts: accounts.filter(account => account.enabled).length,
            activeSessions: sessionRows.filter(session => session.active).length,
            runningSessions: sessionRows.filter(session => session.status === 'running').length,
            pausedSessions: sessionRows.filter(session => session.status === 'paused').length,
            attentionSessions: sessionRows.filter(session => session.issues.length > 0).length,
            interruptedSessions: sessionRows.filter(session => session.interrupted).length,
            unreadAlerts: unread,
        },
        accounts: accounts.map(account => ({
            ...account,
            activeSessions: sessionRows.filter(session => session.accountId === account.id && session.active).length,
        })),
        sessions: sessionRows,
        platforms: [
            { id: 'mt5', name: 'MetaTrader 5', execution: 'supported', detail: 'Requires a connected, trade-enabled bridge and successful strategy/risk preflight. Chart compilation does not establish autonomous compatibility; unsupported Pine strategies are blocked. One active session per account.' },
            { id: 'etoro', name: 'eToro', execution: 'unavailable', detail: 'Account monitoring and manual trading are available. Autonomous Operate execution is not implemented.' },
            { id: 'tradingview', name: 'TradingView', execution: 'tools-only', detail: 'Pine source and tooling workflow only. No connected account execution through Cockpit.' },
        ],
        alerts: {
            externalChannels: externalChannels.length,
            enabledChannels: externalChannels.filter(channel => channel.enabled).length,
            failingChannels: externalChannels.filter(channel => channel.status === 'failing').map(channel => ({
                id: channel.id, name: channel.name, enabled: channel.enabled, lastError: channel.lastError,
            })),
            recent: feed.map(entry => ({
                id: entry.id, title: entry.title, message: entry.message, severity: entry.severity,
                createdAt: entry.createdAt, read: entry.read, eventDefId: entry.eventDefId,
            })),
        },
    };
}
dashboard.get('/dashboard/operations', (c) => {
    try {
        const config = loadMergedWorkspaceConfig(getSettings().workspaceRoot);
        const section = (config.accounts ?? {});
        const accounts = Object.entries(section).map(([id, raw]) => ({
            id,
            label: typeof raw.label === 'string' ? raw.label : id,
            platform: typeof raw.platform === 'string' ? raw.platform : 'unknown',
            environment: typeof raw.environment === 'string' ? raw.environment : 'unknown',
            enabled: raw.enabled === true,
            externalEaActive: raw.externalEaActive === true,
        }));
        return c.json(buildOperationsDashboard(accounts, listOperateSessions(), listChannels(), listFeed({ limit: 8 }), unreadCount()));
    }
    catch (err) {
        console.error('[dashboard] Failed to load operational status:', err);
        return c.json({ error: 'Operational status could not be loaded. Check backend logs and retry.' }, 503);
    }
});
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
