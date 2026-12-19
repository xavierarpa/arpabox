// MT5 Terminal management API routes — provision, launch, stop, status.
import { Hono } from 'hono';
import { getTerminalManager, shutdownTerminalManager } from '../mt5/manager-singleton.js';
import { checkHealth } from '../mt5/terminal-health.js';
const mt5 = new Hono();
// ── GET /terminals — list all terminal instances ────────────────────────────
mt5.get('/terminals', (c) => {
    const tm = getTerminalManager();
    const instances = tm.getAllInstances().map((inst) => ({
        accountId: inst.account.id,
        login: inst.account.login,
        server: inst.account.server,
        port: inst.port,
        status: inst.status,
        pid: inst.pid,
        lastHealthCheck: inst.lastHealthCheck,
    }));
    return c.json(instances);
});
// ── GET /terminals/:accountId — single terminal status ──────────────────────
mt5.get('/terminals/:accountId', async (c) => {
    const accountId = c.req.param('accountId');
    const tm = getTerminalManager();
    const inst = tm.getInstance(accountId);
    if (!inst)
        return c.json({ error: 'Terminal not provisioned' }, 404);
    let health = null;
    if (inst.status === 'running' || inst.status === 'unhealthy') {
        health = await checkHealth(inst);
    }
    return c.json({
        accountId: inst.account.id,
        login: inst.account.login,
        server: inst.account.server,
        port: inst.port,
        status: inst.status,
        pid: inst.pid,
        lastHealthCheck: inst.lastHealthCheck,
        health,
    });
});
// ── POST /terminals/:accountId/provision — set up portable dir + compile ────
mt5.post('/terminals/:accountId/provision', async (c) => {
    const accountId = c.req.param('accountId');
    const body = await c.req.json();
    if (!body.login || !body.password || !body.server) {
        return c.json({ error: 'Missing login, password, or server' }, 400);
    }
    const account = {
        id: accountId,
        login: body.login,
        password: body.password,
        server: body.server,
        symbol: body.symbol ?? 'XAUUSD',
        period: body.period ?? 'H1',
    };
    const tm = getTerminalManager();
    try {
        const inst = await tm.provision(account);
        return c.json({
            accountId: inst.account.id,
            port: inst.port,
            status: inst.status,
            portableDir: inst.portableDir,
        }, 201);
    }
    catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        return c.json({ error: `Provision failed: ${msg}` }, 500);
    }
});
// ── POST /terminals/:accountId/launch — start terminal process ──────────────
mt5.post('/terminals/:accountId/launch', async (c) => {
    const accountId = c.req.param('accountId');
    const tm = getTerminalManager();
    const inst = tm.getInstance(accountId);
    if (!inst)
        return c.json({ error: 'Terminal not provisioned. Call provision first.' }, 404);
    try {
        await tm.launch(accountId);
        return c.json({
            accountId,
            status: inst.status,
            port: inst.port,
            pid: inst.pid,
        });
    }
    catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        return c.json({ error: `Launch failed: ${msg}` }, 500);
    }
});
// ── POST /terminals/:accountId/stop — stop terminal process ─────────────────
mt5.post('/terminals/:accountId/stop', async (c) => {
    const accountId = c.req.param('accountId');
    const tm = getTerminalManager();
    const inst = tm.getInstance(accountId);
    if (!inst)
        return c.json({ error: 'Terminal not found' }, 404);
    try {
        await tm.stop(accountId);
        return c.json({ accountId, status: 'stopped' });
    }
    catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        return c.json({ error: `Stop failed: ${msg}` }, 500);
    }
});
// ── POST /shutdown-portables — gracefully stop all managed MT5 terminals ─────
// Called by the CLI before force-killing the backend process, so that
// terminal64.exe processes are properly terminated even on forced shutdown.
mt5.post('/shutdown-portables', async (c) => {
    await shutdownTerminalManager();
    return c.json({ ok: true });
});
export default mt5;
