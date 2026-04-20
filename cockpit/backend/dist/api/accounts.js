/** Accounts API — manage platform account configurations (ID-based, multi-account). */
import { Hono } from 'hono';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { parse as parseToml, stringify as stringifyToml } from 'smol-toml';
import { getSettings } from '../config.js';
const accounts = new Hono();
const VALID_PLATFORMS = new Set(['etoro', 'mt5']);
const MT5_BRIDGE_URL = 'http://localhost:8510';
// ── MT5 Bridge Helpers ──────────────────────────────────────────────────────
async function mt5BridgeCall(path, opts = {}) {
    const res = await fetch(`${MT5_BRIDGE_URL}${path}`, {
        ...opts,
        headers: { 'Content-Type': 'application/json', ...opts.headers },
        signal: opts.signal ?? AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`MT5 bridge ${path} returned ${res.status}: ${text.slice(0, 200)}`);
    }
    return res.json();
}
async function mt5Login(creds) {
    await mt5BridgeCall('/api/login', {
        method: 'POST',
        body: JSON.stringify({
            account: Number(creds.login),
            password: creds.password,
            server: creds.server,
        }),
    });
}
let instrumentCache = null;
let instrumentCacheTs = 0;
const CACHE_TTL = 24 * 60 * 60 * 1000; // 24 h
async function getInstrumentMap(headers) {
    if (instrumentCache && Date.now() - instrumentCacheTs < CACHE_TTL)
        return instrumentCache;
    try {
        const res = await fetch('https://public-api.etoro.com/api/v1/market-data/instruments', {
            headers: { ...headers, 'x-request-id': randomUUID() },
            signal: AbortSignal.timeout(30_000),
        });
        if (!res.ok)
            return instrumentCache ?? new Map();
        const body = (await res.json());
        const map = new Map();
        for (const i of body.instrumentDisplayDatas) {
            map.set(i.instrumentID, { symbolFull: i.symbolFull, instrumentDisplayName: i.instrumentDisplayName });
        }
        instrumentCache = map;
        instrumentCacheTs = Date.now();
        return map;
    }
    catch {
        return instrumentCache ?? new Map();
    }
}
function enrichPositions(positions, map) {
    for (const pos of positions) {
        const info = map.get(pos.instrumentID);
        if (info) {
            pos.symbolFull = info.symbolFull;
            pos.instrumentDisplayName = info.instrumentDisplayName;
        }
    }
}
function enrichOrders(orders, map) {
    for (const o of orders) {
        const info = map.get(o.instrumentID);
        if (info) {
            o.symbolFull = info.symbolFull;
            o.instrumentDisplayName = info.instrumentDisplayName;
        }
    }
}
function tomlPath() {
    return resolve(getSettings().workspaceRoot, 'arpabox.toml');
}
function credentialsPath() {
    return resolve(getSettings().workspaceRoot, 'arpabox.credentials.toml');
}
function readToml() {
    const p = tomlPath();
    if (!existsSync(p))
        throw new Error('arpabox.toml not found');
    const data = parseToml(readFileSync(p, 'utf-8'));
    // Merge credentials from separate file
    const cp = credentialsPath();
    if (existsSync(cp)) {
        const creds = parseToml(readFileSync(cp, 'utf-8'));
        const credsAccounts = (creds.accounts ?? {});
        const mainAccounts = (data.accounts ?? {});
        for (const [id, secrets] of Object.entries(credsAccounts)) {
            if (mainAccounts[id]) {
                mainAccounts[id].credentials = secrets;
            }
        }
    }
    return data;
}
function writeToml(data) {
    // Extract credentials into separate file, strip from main toml
    const accounts = (data.accounts ?? {});
    const creds = { accounts: {} };
    const credsAccounts = creds.accounts;
    for (const [id, acct] of Object.entries(accounts)) {
        if (acct.credentials) {
            credsAccounts[id] = acct.credentials;
            delete acct.credentials;
        }
    }
    writeFileSync(tomlPath(), stringifyToml(data), 'utf-8');
    if (Object.keys(credsAccounts).length > 0) {
        writeFileSync(credentialsPath(), stringifyToml(creds), 'utf-8');
    }
}
function getAccountsSection(data) {
    return (data.accounts ?? {});
}
function toEntry(id, raw) {
    return {
        id,
        platform: raw.platform ?? '',
        label: raw.label ?? '',
        environment: raw.environment ?? '',
        enabled: raw.enabled ?? false,
        credentials: raw.credentials ?? {},
    };
}
function shortId() {
    return randomUUID().slice(0, 8);
}
// ── GET / — list all accounts ───────────────────────────────────────────────
accounts.get('/', (c) => {
    const data = readToml();
    const section = getAccountsSection(data);
    const entries = Object.entries(section).map(([id, raw]) => toEntry(id, raw));
    return c.json(entries);
});
// ── POST / — create new account ─────────────────────────────────────────────
accounts.post('/', async (c) => {
    const body = await c.req.json();
    const platform = body.platform;
    if (!platform || !VALID_PLATFORMS.has(platform)) {
        return c.json({ error: `Invalid platform. Valid: ${[...VALID_PLATFORMS].sort().join(', ')}` }, 400);
    }
    const id = shortId();
    const entry = {
        platform,
        label: body.label ?? '',
        environment: body.environment ?? '',
        enabled: body.enabled ?? true,
        credentials: body.credentials ?? {},
    };
    const data = readToml();
    if (!data.accounts)
        data.accounts = {};
    data.accounts[id] = entry;
    writeToml(data);
    return c.json({ id, ...entry }, 201);
});
// ── PUT /:id — update account ───────────────────────────────────────────────
accounts.put('/:id', async (c) => {
    const id = c.req.param('id');
    const data = readToml();
    const section = getAccountsSection(data);
    if (!section[id])
        return c.json({ error: 'Account not found' }, 404);
    const body = await c.req.json();
    const existing = section[id];
    const updated = {
        platform: existing.platform, // platform cannot change
        label: body.label ?? existing.label,
        environment: body.environment ?? existing.environment,
        enabled: body.enabled ?? existing.enabled,
        credentials: body.credentials ?? existing.credentials,
    };
    data.accounts[id] = updated;
    writeToml(data);
    return c.json({ status: 'saved' });
});
// ── DELETE /:id ─────────────────────────────────────────────────────────────
accounts.delete('/:id', (c) => {
    const id = c.req.param('id');
    const data = readToml();
    const section = data.accounts;
    if (!section?.[id])
        return c.json({ error: 'Account not found' }, 404);
    delete section[id];
    if (!Object.keys(section).length)
        delete data.accounts;
    writeToml(data);
    return c.json({ status: 'deleted' });
});
// ── POST /:id/test ──────────────────────────────────────────────────────────
accounts.post('/:id/test', async (c) => {
    const id = c.req.param('id');
    const data = readToml();
    const section = getAccountsSection(data);
    if (!section[id])
        return c.json({ error: 'Account not found' }, 404);
    const account = toEntry(id, section[id]);
    if (!account.enabled)
        return c.json({ ok: false, detail: 'Account not enabled' });
    const creds = account.credentials;
    if (account.platform === 'etoro') {
        if (!creds.apiKey || !creds.userKey)
            return c.json({ ok: false, detail: 'Missing API Key or User Key' });
        try {
            const res = await fetch('https://public-api.etoro.com/api/v1/watchlists', {
                method: 'GET',
                headers: {
                    'x-request-id': randomUUID(),
                    'x-api-key': creds.apiKey,
                    'x-user-key': creds.userKey,
                },
                signal: AbortSignal.timeout(10_000),
            });
            if (res.ok) {
                return c.json({ ok: true, detail: `Connected (HTTP ${res.status})` });
            }
            const body = await res.text().catch(() => '');
            return c.json({ ok: false, detail: `eToro API returned ${res.status}: ${body.slice(0, 120)}` });
        }
        catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            return c.json({ ok: false, detail: `Connection failed: ${msg}` });
        }
    }
    if (account.platform === 'mt5') {
        if (!creds.login || !creds.password || !creds.server)
            return c.json({ ok: false, detail: 'Missing login, password, or server' });
        try {
            // Health check first
            await mt5BridgeCall('/api/health');
            // Attempt actual login with credentials
            await mt5Login(creds);
            // Verify by fetching account info
            const info = await mt5BridgeCall('/api/account-info');
            const login = info.login ?? creds.login;
            const server = info.server ?? creds.server;
            return c.json({ ok: true, detail: `Connected: account ${login} on ${server}` });
        }
        catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            if (msg.includes('fetch failed') || msg.includes('ECONNREFUSED')) {
                return c.json({ ok: false, detail: `MT5 bridge not reachable at ${MT5_BRIDGE_URL}` });
            }
            return c.json({ ok: false, detail: `MT5 login failed: ${msg}` });
        }
    }
    return c.json({ ok: false, detail: 'Unknown platform' });
});
// ── GET /:id/info — fetch live account info (portfolio, PnL) ────────────────
accounts.get('/:id/info', async (c) => {
    const id = c.req.param('id');
    const data = readToml();
    const section = getAccountsSection(data);
    if (!section[id])
        return c.json({ error: 'Account not found' }, 404);
    const account = toEntry(id, section[id]);
    const creds = account.credentials;
    if (account.platform === 'etoro') {
        if (!creds.apiKey || !creds.userKey) {
            return c.json({ error: 'Missing API Key or User Key' }, 400);
        }
        const headers = {
            'x-request-id': randomUUID(),
            'x-api-key': creds.apiKey,
            'x-user-key': creds.userKey,
        };
        try {
            // Fetch PnL data (try demo first — the user key determines environment)
            const [pnlDemo, pnlReal] = await Promise.allSettled([
                fetch('https://public-api.etoro.com/api/v1/trading/info/demo/pnl', {
                    headers: { ...headers, 'x-request-id': randomUUID() },
                    signal: AbortSignal.timeout(15_000),
                }),
                fetch('https://public-api.etoro.com/api/v1/trading/info/real/pnl', {
                    headers: { ...headers, 'x-request-id': randomUUID() },
                    signal: AbortSignal.timeout(15_000),
                }),
            ]);
            let pnlData = null;
            let pnlEnv = '';
            // The user key is tied to one environment; the other will 401/403
            for (const [env, result] of [['demo', pnlDemo], ['real', pnlReal]]) {
                if (result.status === 'fulfilled' && result.value.ok) {
                    pnlData = await result.value.json();
                    pnlEnv = env;
                    break;
                }
            }
            if (!pnlData) {
                return c.json({ error: 'Could not fetch PnL data from eToro' }, 502);
            }
            // Persist detected environment back to TOML if it differs
            if (pnlEnv && account.environment !== pnlEnv) {
                const freshData = readToml();
                const freshSection = getAccountsSection(freshData);
                if (freshSection[id]) {
                    freshSection[id].environment = pnlEnv;
                    writeToml(freshData);
                }
            }
            // Detect readonly vs readwrite by probing a write endpoint.
            // POST /watchlists with invalid body: 403 = readonly key, anything else = readwrite.
            let readonly = false;
            try {
                const probeRes = await fetch('https://public-api.etoro.com/api/v1/watchlists', {
                    method: 'POST',
                    headers: {
                        ...headers,
                        'x-request-id': randomUUID(),
                        'Content-Type': 'application/json',
                    },
                    body: '{"name":""}',
                    signal: AbortSignal.timeout(10_000),
                });
                readonly = probeRes.status === 403;
            }
            catch {
                // If probe fails, leave as false (unknown → assume readwrite)
            }
            // Enrich positions & orders with instrument names
            const pnl = pnlData;
            const cp = pnl.clientPortfolio;
            if (cp) {
                const imap = await getInstrumentMap(headers);
                if (imap.size > 0) {
                    enrichPositions(cp.positions ?? [], imap);
                    enrichOrders(cp.orders ?? [], imap);
                    enrichOrders(cp.stockOrders ?? [], imap);
                    enrichOrders(cp.entryOrders ?? [], imap);
                    // Also enrich mirror positions
                    for (const m of cp.mirrors ?? []) {
                        enrichPositions(m.positions ?? [], imap);
                    }
                }
            }
            return c.json({ environment: pnlEnv, readonly, pnl: pnlData });
        }
        catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            return c.json({ error: `eToro API error: ${msg}` }, 502);
        }
    }
    if (account.platform === 'mt5') {
        if (!creds.login || !creds.password || !creds.server) {
            return c.json({ error: 'Missing MT5 credentials (login, password, server)' }, 400);
        }
        try {
            // Login to the correct account (only one session at a time)
            await mt5Login(creds);
            // Fetch account info, positions, and orders in parallel
            const [accountInfo, positions, orders] = await Promise.all([
                mt5BridgeCall('/api/account-info'),
                mt5BridgeCall('/api/positions'),
                mt5BridgeCall('/api/orders'),
            ]);
            // Detect environment from server name
            const serverName = accountInfo.server ?? creds.server;
            const detectedEnv = /demo/i.test(serverName) ? 'demo' : 'real';
            // Persist detected environment if it differs
            if (account.environment !== detectedEnv) {
                const freshData = readToml();
                const freshSection = getAccountsSection(freshData);
                if (freshSection[id]) {
                    freshSection[id].environment = detectedEnv;
                    writeToml(freshData);
                }
            }
            // trade_allowed = false means investor (read-only) password
            const readonly = !(accountInfo.trade_allowed ?? true);
            return c.json({
                platform: 'mt5',
                environment: detectedEnv,
                readonly,
                accountInfo: {
                    login: accountInfo.login,
                    balance: accountInfo.balance,
                    equity: accountInfo.equity,
                    margin: accountInfo.margin,
                    marginFree: accountInfo.margin_free,
                    marginLevel: accountInfo.margin_level,
                    currency: accountInfo.currency,
                    server: accountInfo.server,
                    leverage: accountInfo.leverage,
                    tradeAllowed: accountInfo.trade_allowed,
                },
                positions: (positions ?? []).map((p) => ({
                    ticket: p.ticket,
                    symbol: p.symbol,
                    type: p.type, // 0 = BUY, 1 = SELL
                    volume: p.volume,
                    priceOpen: p.price_open,
                    priceCurrent: p.price_current,
                    sl: p.sl,
                    tp: p.tp,
                    profit: p.profit,
                    swap: p.swap,
                    commission: p.commission ?? 0,
                    magic: p.magic,
                    comment: p.comment,
                    time: p.time,
                    timeUpdate: p.time_update,
                })),
                orders: (orders ?? []).map((o) => ({
                    ticket: o.ticket,
                    symbol: o.symbol,
                    type: o.type,
                    volumeInitial: o.volume_initial,
                    volumeCurrent: o.volume_current,
                    priceOpen: o.price_open,
                    priceCurrent: o.price_current,
                    sl: o.sl,
                    tp: o.tp,
                    magic: o.magic,
                    comment: o.comment,
                    time: o.time_setup,
                })),
            });
        }
        catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            if (msg.includes('fetch failed') || msg.includes('ECONNREFUSED')) {
                return c.json({ error: `MT5 bridge not reachable at ${MT5_BRIDGE_URL}` }, 502);
            }
            return c.json({ error: `MT5 error: ${msg}` }, 502);
        }
    }
    return c.json({ error: 'Unknown platform' }, 400);
});
accounts.get('/:id/report', async (c) => {
    const id = c.req.param('id');
    const data = readToml();
    const section = getAccountsSection(data);
    if (!section[id])
        return c.json({ error: 'Account not found' }, 404);
    const account = toEntry(id, section[id]);
    const creds = account.credentials;
    if (account.platform !== 'etoro') {
        return c.json({ error: 'Reports only supported for eToro accounts' }, 400);
    }
    if (!creds.apiKey || !creds.userKey) {
        return c.json({ error: 'Missing API Key or User Key' }, 400);
    }
    const headers = {
        'x-request-id': randomUUID(),
        'x-api-key': creds.apiKey,
        'x-user-key': creds.userKey,
    };
    try {
        // Fetch PnL data
        const [pnlDemo, pnlReal] = await Promise.allSettled([
            fetch('https://public-api.etoro.com/api/v1/trading/info/demo/pnl', {
                headers: { ...headers, 'x-request-id': randomUUID() },
                signal: AbortSignal.timeout(15_000),
            }),
            fetch('https://public-api.etoro.com/api/v1/trading/info/real/pnl', {
                headers: { ...headers, 'x-request-id': randomUUID() },
                signal: AbortSignal.timeout(15_000),
            }),
        ]);
        let pnlData = null;
        let pnlEnv = '';
        for (const [env, result] of [['demo', pnlDemo], ['real', pnlReal]]) {
            if (result.status === 'fulfilled' && result.value.ok) {
                pnlData = (await result.value.json());
                pnlEnv = env;
                break;
            }
        }
        if (!pnlData)
            return c.json({ error: 'Could not fetch PnL data from eToro' }, 502);
        const cp = pnlData.clientPortfolio;
        if (!cp)
            return c.json({ error: 'No portfolio data' }, 502);
        // Enrich instruments
        const imap = await getInstrumentMap(headers);
        const rawPositions = cp.positions ?? [];
        enrichPositions(rawPositions, imap);
        // Also include mirror positions
        for (const m of cp.mirrors ?? []) {
            const mirrorPos = m.positions ?? [];
            enrichPositions(mirrorPos, imap);
            rawPositions.push(...mirrorPos);
        }
        // Build normalized positions
        const positions = rawPositions.map((p) => {
            const amount = p.amount ?? 0;
            const pnl = (p.unrealizedPnL?.pnL) ?? 0;
            const openRate = p.openRate ?? 0;
            const closeRate = (p.unrealizedPnL?.closeRate) ?? openRate;
            const isBuy = p.isBuy;
            const sl = p.stopLossRate ?? 0;
            const noSL = p.isNoStopLoss;
            const hasSL = !noSL && sl > 0;
            const units = p.units ?? 0;
            const slDistance = hasSL ? Math.abs(openRate - sl) : 0;
            const maxLoss = hasSL ? slDistance * units : amount; // no SL = could lose full amount
            return {
                instrumentID: p.instrumentID ?? 0,
                symbolFull: p.symbolFull || p.instrumentDisplayName || `#${p.instrumentID}`,
                isBuy,
                amount,
                units,
                leverage: p.leverage ?? 1,
                openRate,
                pnl,
                pnlPct: amount ? (pnl / amount) * 100 : 0,
                fees: (p.totalFees ?? 0) + (p.totalExternalFees ?? 0),
                hasSL,
                slDistance,
                maxLoss,
                openDateTime: p.openDateTime ?? '',
            };
        });
        // Credit & computed values
        const credit = cp.credit ?? 0;
        let pendingOrders = 0;
        for (const o of cp.ordersForOpen ?? []) {
            if ((o.mirrorID ?? 0) === 0)
                pendingOrders += o.amount ?? 0;
        }
        for (const o of cp.orders ?? []) {
            pendingOrders += o.amount ?? 0;
        }
        const availableCash = credit - pendingOrders;
        const totalInvested = positions.reduce((s, p) => s + p.amount, 0);
        const unrealizedPnl = positions.reduce((s, p) => s + p.pnl, 0);
        const equity = availableCash + totalInvested + unrealizedPnl;
        const totalFees = positions.reduce((s, p) => s + p.fees, 0);
        // Exposure breakdown by symbol
        const bySymbol = new Map();
        for (const p of positions) {
            const key = p.symbolFull;
            const cur = bySymbol.get(key) ?? { amount: 0, pnl: 0, count: 0, units: 0 };
            cur.amount += p.amount;
            cur.pnl += p.pnl;
            cur.count += 1;
            cur.units += p.units;
            bySymbol.set(key, cur);
        }
        const exposure = [...bySymbol.entries()]
            .map(([symbol, d]) => ({
            symbol,
            invested: d.amount,
            pnl: d.pnl,
            positions: d.count,
            units: d.units,
            weightPct: totalInvested ? (d.amount / totalInvested) * 100 : 0,
        }))
            .sort((a, b) => b.invested - a.invested);
        // Side distribution
        const longAmount = positions.filter(p => p.isBuy).reduce((s, p) => s + p.amount, 0);
        const shortAmount = positions.filter(p => !p.isBuy).reduce((s, p) => s + p.amount, 0);
        // Risk overview
        const withoutSL = positions.filter(p => !p.hasSL).length;
        const totalMaxLoss = positions.reduce((s, p) => s + p.maxLoss, 0);
        // Top winners and losers
        const sorted = [...positions].sort((a, b) => b.pnl - a.pnl);
        const topWinners = sorted.slice(0, 5).filter(p => p.pnl > 0);
        const topLosers = sorted.slice(-5).filter(p => p.pnl < 0).reverse();
        return c.json({
            generatedAt: new Date().toISOString(),
            environment: pnlEnv,
            account: { id, label: account.label, platform: account.platform },
            summary: {
                equity,
                availableCash,
                totalInvested,
                unrealizedPnl,
                totalFees,
                positionCount: positions.length,
            },
            exposure,
            sideDistribution: {
                long: { amount: longAmount, pct: totalInvested ? (longAmount / totalInvested) * 100 : 0, count: positions.filter(p => p.isBuy).length },
                short: { amount: shortAmount, pct: totalInvested ? (shortAmount / totalInvested) * 100 : 0, count: positions.filter(p => !p.isBuy).length },
            },
            risk: {
                positionsWithoutSL: withoutSL,
                totalMaxLoss,
                maxLossPctOfEquity: equity ? (totalMaxLoss / equity) * 100 : 0,
            },
            topWinners,
            topLosers,
            positions,
        });
    }
    catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        return c.json({ error: `Report generation failed: ${msg}` }, 502);
    }
});
export default accounts;
