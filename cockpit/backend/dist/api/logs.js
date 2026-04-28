/** Logs API — browse backtest runs, trades, candles, indicator configs. */
import { Hono } from 'hono';
import { readdirSync, readFileSync, writeFileSync, existsSync, statSync, renameSync, mkdirSync, rmSync, } from 'node:fs';
import { resolve } from 'node:path';
import { getSettings } from '../config.js';
const logs = new Hono();
// ── Helpers ─────────────────────────────────────────────────────────────────
function logsBase() {
    const s = getSettings();
    const base = s.arpaboxConfig.logs?.base_dir ?? 'logs';
    return resolve(s.workspaceRoot, base);
}
function safeRelPath(rel) {
    return !rel.includes('..') && !rel.startsWith('/') && !rel.startsWith('\\');
}
function readJsonSafe(path) {
    if (!existsSync(path))
        return null;
    try {
        return JSON.parse(readFileSync(path, 'utf-8'));
    }
    catch {
        return null;
    }
}
function readJsonlSafe(path) {
    if (!existsSync(path))
        return [];
    try {
        return readFileSync(path, 'utf-8')
            .split('\n').filter(l => l.trim())
            .map(l => JSON.parse(l));
    }
    catch {
        return [];
    }
}
// ── Helpers — path resolution ────────────────────────────────────────────────
function backtestDir(platform, runId) {
    return resolve(logsBase(), platform, 'backtest', runId);
}
/** List symbol subdirectories that contain candles.json */
function symbolDirs(dir) {
    if (!existsSync(dir))
        return [];
    return readdirSync(dir).filter(f => {
        const sub = resolve(dir, f);
        return statSync(sub).isDirectory() && existsSync(resolve(sub, 'candles.json'));
    });
}
function hasTradeViewer(dir) {
    return symbolDirs(dir).length > 0;
}
function hasReport(dir) {
    return symbolDirs(dir).some(s => existsSync(resolve(dir, s, 'summary.json')));
}
// ── GET /backtests — list all backtest runs ─────────────────────────────────
logs.get('/backtests', (c) => {
    const root = logsBase();
    const runs = [];
    if (!existsSync(root))
        return c.json(runs);
    for (const platform of readdirSync(root).sort()) {
        const pDir = resolve(root, platform);
        if (!statSync(pDir).isDirectory())
            continue;
        const btDir = resolve(pDir, 'backtest');
        if (!existsSync(btDir) || !statSync(btDir).isDirectory())
            continue;
        for (const run of readdirSync(btDir).sort().reverse()) {
            const rDir = resolve(btDir, run);
            if (!statSync(rDir).isDirectory())
                continue;
            const summary = readJsonSafe(resolve(rDir, 'summary.json'));
            const manifest = readJsonSafe(resolve(rDir, 'manifest.json'));
            const syms = symbolDirs(rDir).sort();
            runs.push({
                id: run, platform, path: `${platform}/backtest/${run}`,
                has_tradeviewer: hasTradeViewer(rDir),
                has_report: hasReport(rDir),
                summary: summary ?? null,
                manifest: manifest ?? null,
                symbols: syms,
            });
        }
    }
    return c.json(runs);
});
// ── GET /backtests/:platform/:id/summary ────────────────────────────────────
logs.get('/backtests/:platform/:id/summary', (c) => {
    const dir = backtestDir(c.req.param('platform'), c.req.param('id'));
    const summary = readJsonSafe(resolve(dir, 'summary.json'));
    if (!summary)
        return c.json({ error: 'summary.json not found' }, 404);
    return c.json(summary);
});
// ── GET /backtests/:platform/:id/report ─────────────────────────────────────
logs.get('/backtests/:platform/:id/report', (c) => {
    const dir = backtestDir(c.req.param('platform'), c.req.param('id'));
    const report = readJsonSafe(resolve(dir, 'report', 'report.json'));
    if (!report)
        return c.json({ error: 'report not found' }, 404);
    return c.json(report);
});
// ── GET /backtests/:platform/:id/trades ─────────────────────────────────────
logs.get('/backtests/:platform/:id/trades', (c) => {
    const dir = backtestDir(c.req.param('platform'), c.req.param('id'));
    if (!existsSync(dir))
        return c.json({ error: 'Not found' }, 404);
    const all = [];
    for (const sym of symbolDirs(dir)) {
        const symDir = resolve(dir, sym);
        const jsonl = resolve(symDir, 'trades.jsonl');
        const json = resolve(symDir, 'trades.json');
        const trades = existsSync(jsonl)
            ? readJsonlSafe(jsonl)
            : existsSync(json)
                ? (readJsonSafe(json) ?? [])
                : [];
        for (const t of trades)
            all.push({ ...t, symbol: sym });
    }
    return c.json(all);
});
// ── GET /backtests/:platform/:id/all-candles ────────────────────────────────
logs.get('/backtests/:platform/:id/all-candles', (c) => {
    const dir = backtestDir(c.req.param('platform'), c.req.param('id'));
    if (!existsSync(dir))
        return c.json({});
    const result = {};
    for (const sym of symbolDirs(dir)) {
        result[sym] = readJsonSafe(resolve(dir, sym, 'candles.json')) ?? [];
    }
    return c.json(result);
});
// ── GET /backtests/:platform/:id/symbols ────────────────────────────────────
logs.get('/backtests/:platform/:id/symbols', (c) => {
    const dir = backtestDir(c.req.param('platform'), c.req.param('id'));
    return c.json(symbolDirs(dir).sort());
});
// ── GET /backtests/:platform/:id/instrument-summaries ───────────────────────
logs.get('/backtests/:platform/:id/instrument-summaries', (c) => {
    const dir = backtestDir(c.req.param('platform'), c.req.param('id'));
    if (!existsSync(dir))
        return c.json({});
    const result = {};
    for (const sym of symbolDirs(dir)) {
        const s = readJsonSafe(resolve(dir, sym, 'summary.json'));
        if (s)
            result[sym] = s;
    }
    return c.json(result);
});
// ── GET /backtests/:platform/:id/tradeviewer/:symbol ────────────────────────
logs.get('/backtests/:platform/:id/tradeviewer/:symbol', (c) => {
    const dir = backtestDir(c.req.param('platform'), c.req.param('id'));
    const symbol = decodeURIComponent(c.req.param('symbol'));
    const symDir = resolve(dir, symbol);
    if (!existsSync(symDir))
        return c.json({ error: 'Not found' }, 404);
    const candles = readJsonSafe(resolve(symDir, 'candles.json')) ?? [];
    const pine_artifacts = readJsonSafe(resolve(symDir, 'pine_artifacts.json'));
    const indicator_config = readJsonSafe(resolve(symDir, 'indicator_config.json'));
    return c.json({ symbol, candles, pine_artifacts: pine_artifacts ?? null, indicator_config: indicator_config ?? null });
});
// ── PATCH /backtests/:platform/:id/rename ───────────────────────────────────
logs.patch('/backtests/:platform/:id/rename', async (c) => {
    const platform = c.req.param('platform');
    const runId = c.req.param('id');
    const { new_name } = await c.req.json();
    if (!new_name || !safeRelPath(new_name))
        return c.json({ error: 'Invalid new_name' }, 400);
    const oldDir = backtestDir(platform, runId);
    if (!existsSync(oldDir))
        return c.json({ error: 'Not found' }, 404);
    const newDir = resolve(logsBase(), platform, 'backtest', new_name);
    renameSync(oldDir, newDir);
    return c.json({ id: new_name });
});
// ── Indicator Config CRUD ───────────────────────────────────────────────────
logs.get('/backtests/:platform/:id/:symbol/indicator', (c) => {
    const dir = backtestDir(c.req.param('platform'), c.req.param('id'));
    const symbol = decodeURIComponent(c.req.param('symbol'));
    const cfgPath = resolve(dir, symbol, 'indicator_config.json');
    return c.json(readJsonSafe(cfgPath) ?? null);
});
logs.post('/backtests/:platform/:id/:symbol/indicator', async (c) => {
    const dir = backtestDir(c.req.param('platform'), c.req.param('id'));
    const symbol = decodeURIComponent(c.req.param('symbol'));
    const symDir = resolve(dir, symbol);
    mkdirSync(symDir, { recursive: true });
    const body = await c.req.json();
    writeFileSync(resolve(symDir, 'indicator_config.json'), JSON.stringify(body, null, 2), 'utf-8');
    return c.json({ status: 'saved' });
});
logs.delete('/backtests/:platform/:id/:symbol/indicator', (c) => {
    const dir = backtestDir(c.req.param('platform'), c.req.param('id'));
    const symbol = decodeURIComponent(c.req.param('symbol'));
    const cfgPath = resolve(dir, symbol, 'indicator_config.json');
    if (existsSync(cfgPath))
        rmSync(cfgPath);
    return c.json({ status: 'deleted' });
});
// ── DELETE /backtests/:platform/:id — delete a single backtest run ──────────
logs.delete('/backtests/:platform/:id', (c) => {
    const platform = c.req.param('platform');
    const runId = c.req.param('id');
    if (!safeRelPath(platform) || !safeRelPath(runId))
        return c.json({ error: 'Invalid path' }, 400);
    const dir = backtestDir(platform, runId);
    if (!existsSync(dir))
        return c.json({ error: 'Not found' }, 404);
    rmSync(dir, { recursive: true, force: true });
    return c.json({ status: 'deleted' });
});
// ── DELETE /backtests — delete all backtest runs ────────────────────────────
logs.delete('/backtests', (c) => {
    const root = logsBase();
    if (!existsSync(root))
        return c.json({ deleted: 0 });
    let deleted = 0;
    for (const platform of readdirSync(root)) {
        const btDir = resolve(root, platform, 'backtest');
        if (!existsSync(btDir) || !statSync(btDir).isDirectory())
            continue;
        for (const run of readdirSync(btDir)) {
            const rDir = resolve(btDir, run);
            if (!statSync(rDir).isDirectory())
                continue;
            rmSync(rDir, { recursive: true, force: true });
            deleted++;
        }
    }
    return c.json({ deleted });
});
// ── Account Reports ─────────────────────────────────────────────────────────
function accountReportDir(platform, reportId) {
    return resolve(logsBase(), platform, 'account', reportId);
}
logs.get('/account-reports', (c) => {
    const root = logsBase();
    const reports = [];
    if (!existsSync(root))
        return c.json(reports);
    for (const platform of readdirSync(root).sort()) {
        const pDir = resolve(root, platform);
        if (!statSync(pDir).isDirectory())
            continue;
        const accDir = resolve(pDir, 'account');
        if (!existsSync(accDir) || !statSync(accDir).isDirectory())
            continue;
        for (const reportId of readdirSync(accDir).sort().reverse()) {
            const rDir = resolve(accDir, reportId);
            if (!statSync(rDir).isDirectory())
                continue;
            const manifest = readJsonSafe(resolve(rDir, 'manifest.json'));
            const summary = readJsonSafe(resolve(rDir, 'summary.json'));
            reports.push({
                id: reportId,
                platform,
                path: `${platform}/account/${reportId}`,
                manifest: manifest ?? null,
                summary: summary ?? null,
            });
        }
    }
    return c.json(reports);
});
logs.get('/account-reports/:platform/:id', (c) => {
    const platform = c.req.param('platform');
    const reportId = c.req.param('id');
    const dir = accountReportDir(platform, reportId);
    if (!existsSync(dir))
        return c.json({ error: 'Not found' }, 404);
    const manifest = readJsonSafe(resolve(dir, 'manifest.json'));
    const summary = readJsonSafe(resolve(dir, 'summary.json'));
    const positions = readJsonSafe(resolve(dir, 'positions.json'));
    const pendingOrders = readJsonSafe(resolve(dir, 'pending-orders.json'));
    const history = readJsonSafe(resolve(dir, 'history.json'));
    const raw = readJsonSafe(resolve(dir, 'raw-report.json'));
    return c.json({
        id: reportId,
        platform,
        manifest: manifest ?? null,
        summary: summary ?? null,
        positions: positions ?? [],
        pendingOrders: pendingOrders ?? [],
        history: history ?? null,
        raw: raw ?? null,
    });
});
logs.delete('/account-reports/:platform/:id', (c) => {
    const platform = c.req.param('platform');
    const reportId = c.req.param('id');
    if (!safeRelPath(platform) || !safeRelPath(reportId))
        return c.json({ error: 'Invalid path' }, 400);
    const dir = accountReportDir(platform, reportId);
    if (!existsSync(dir))
        return c.json({ error: 'Not found' }, 404);
    rmSync(dir, { recursive: true, force: true });
    return c.json({ status: 'deleted' });
});
logs.patch('/account-reports/:platform/:id/rename', async (c) => {
    const platform = c.req.param('platform');
    const reportId = c.req.param('id');
    const { new_name } = await c.req.json();
    if (!new_name || !safeRelPath(new_name))
        return c.json({ error: 'Invalid new_name' }, 400);
    const oldDir = accountReportDir(platform, reportId);
    if (!existsSync(oldDir))
        return c.json({ error: 'Not found' }, 404);
    const newDir = resolve(logsBase(), platform, 'account', new_name);
    renameSync(oldDir, newDir);
    return c.json({ id: new_name });
});
// ── GET /symbols — unique symbols across all runs ───────────────────────────
logs.get('/symbols', (c) => {
    const root = logsBase();
    const symbols = new Set();
    if (!existsSync(root))
        return c.json([]);
    for (const platform of readdirSync(root)) {
        const btDir = resolve(root, platform, 'backtest');
        if (!existsSync(btDir) || !statSync(btDir).isDirectory())
            continue;
        for (const run of readdirSync(btDir)) {
            const rDir = resolve(btDir, run);
            if (!statSync(rDir).isDirectory())
                continue;
            for (const sym of symbolDirs(rDir))
                symbols.add(sym);
        }
    }
    return c.json([...symbols].sort());
});
export default logs;
