/** Simulator API — in-process strategy execution via @arpabox/core. */
import { Hono } from 'hono';
import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { getSettings } from '../config.js';
const simulator = new Hono();
// ── GET /config ─────────────────────────────────────────────────────────────
simulator.get('/simulator/config', (c) => {
    const s = getSettings();
    const cfg = s.arpaboxConfig;
    const bt = cfg.backtest ?? {};
    return c.json({
        defaults: {
            source: bt.source ?? 'yahoo',
            symbol: 'GOLD',
            timeframe: bt.period ?? '1m',
            count: bt.count ?? 1000,
            capital: bt.capital ?? 10_000,
            risk_pct: bt.risk_pct ?? 0.01,
            max_trades: bt.max_trades ?? 3,
            session: bt.session ?? 'always',
        },
        sources: [
            { id: 'yahoo', label: 'Yahoo Finance', enabled: true },
            { id: 'etoro', label: 'eToro API', enabled: true },
        ],
        timeframes: ['1m', '5m', '15m', '30m', '1H', '4H', '1D', '1W'],
        sessions: ['always', 'strict', 'extended'],
    });
});
simulator.post('/simulator/run', async (c) => {
    const req = await c.req.json();
    // Validate
    const validSources = new Set(['yahoo', 'etoro']);
    if (!validSources.has(req.source))
        return c.json({ error: `Invalid source: ${req.source}` }, 400);
    if (!req.symbol)
        return c.json({ error: 'Symbol required' }, 400);
    try {
        // Dynamic import — runBacktestPipeline needs a RunStrategyFn callback
        // Full in-process sim requires wiring candle fetch + strategy; placeholder for now
        return c.json({
            error: 'In-process simulation not yet wired. Use /api/backtest/run for subprocess execution.',
        }, 501);
    }
    catch (e) {
        return c.json({ error: `Simulation failed: ${e}` }, 500);
    }
});
function deriveDateRange(candles) {
    const first = candles?.[0]?.t;
    const last = candles?.[candles.length - 1]?.t;
    return {
        ...(typeof first === 'string' ? { date_start: first } : {}),
        ...(typeof last === 'string' ? { date_end: last } : {}),
    };
}
simulator.post('/simulator/save-report', async (c) => {
    const req = await c.req.json();
    const summary = req.data ?? req.summary;
    if (!req.name || !summary)
        return c.json({ error: 'name and summary data required' }, 400);
    const s = getSettings();
    const base = s.arpaboxConfig.logs?.base_dir ?? 'logs';
    const outDir = resolve(s.workspaceRoot, base, 'simulator', 'backtest', req.name);
    mkdirSync(outDir, { recursive: true });
    // Save summary
    writeFileSync(resolve(outDir, 'summary.json'), JSON.stringify({ ...summary, ...deriveDateRange(req.candles) }, null, 2), 'utf-8');
    return c.json({ status: 'saved', path: outDir });
});
export default simulator;
