/** Accounts API — manage platform account configurations (ID-based, multi-account). */

import { Hono } from 'hono';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { parse as parseToml, stringify as stringifyToml } from 'smol-toml';
import { getSettings } from '../config.js';

const accounts = new Hono();

const VALID_PLATFORMS = new Set(['etoro', 'mt5']);

// ── eToro Instrument Cache ──────────────────────────────────────────────────

interface InstrumentInfo {
  symbolFull: string;
  instrumentDisplayName: string;
}

let instrumentCache: Map<number, InstrumentInfo> | null = null;
let instrumentCacheTs = 0;
const CACHE_TTL = 24 * 60 * 60 * 1000; // 24 h

async function getInstrumentMap(headers: Record<string, string>): Promise<Map<number, InstrumentInfo>> {
  if (instrumentCache && Date.now() - instrumentCacheTs < CACHE_TTL) return instrumentCache;
  try {
    const res = await fetch('https://public-api.etoro.com/api/v1/market-data/instruments', {
      headers: { ...headers, 'x-request-id': randomUUID() },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) return instrumentCache ?? new Map();
    const body = (await res.json()) as {
      instrumentDisplayDatas: { instrumentID: number; symbolFull: string; instrumentDisplayName: string }[];
    };
    const map = new Map<number, InstrumentInfo>();
    for (const i of body.instrumentDisplayDatas) {
      map.set(i.instrumentID, { symbolFull: i.symbolFull, instrumentDisplayName: i.instrumentDisplayName });
    }
    instrumentCache = map;
    instrumentCacheTs = Date.now();
    return map;
  } catch {
    return instrumentCache ?? new Map();
  }
}

function enrichPositions(positions: Array<Record<string, unknown>>, map: Map<number, InstrumentInfo>): void {
  for (const pos of positions) {
    const info = map.get(pos.instrumentID as number);
    if (info) {
      pos.symbolFull = info.symbolFull;
      pos.instrumentDisplayName = info.instrumentDisplayName;
    }
  }
}

function enrichOrders(orders: Array<Record<string, unknown>>, map: Map<number, InstrumentInfo>): void {
  for (const o of orders) {
    const info = map.get(o.instrumentID as number);
    if (info) {
      o.symbolFull = info.symbolFull;
      o.instrumentDisplayName = info.instrumentDisplayName;
    }
  }
}

interface AccountEntry {
  id: string;
  platform: string;
  label: string;
  environment: string;
  enabled: boolean;
  credentials: Record<string, string>;
}

function tomlPath(): string {
  return resolve(getSettings().workspaceRoot, 'arpabox.toml');
}

function credentialsPath(): string {
  return resolve(getSettings().workspaceRoot, 'arpabox.credentials.toml');
}

function readToml(): Record<string, unknown> {
  const p = tomlPath();
  if (!existsSync(p)) throw new Error('arpabox.toml not found');
  const data = parseToml(readFileSync(p, 'utf-8')) as Record<string, unknown>;

  // Merge credentials from separate file
  const cp = credentialsPath();
  if (existsSync(cp)) {
    const creds = parseToml(readFileSync(cp, 'utf-8')) as Record<string, unknown>;
    const credsAccounts = (creds.accounts ?? {}) as Record<string, Record<string, string>>;
    const mainAccounts = (data.accounts ?? {}) as Record<string, Record<string, unknown>>;
    for (const [id, secrets] of Object.entries(credsAccounts)) {
      if (mainAccounts[id]) {
        mainAccounts[id].credentials = secrets;
      }
    }
  }

  return data;
}

function writeToml(data: Record<string, unknown>): void {
  // Extract credentials into separate file, strip from main toml
  const accounts = (data.accounts ?? {}) as Record<string, Record<string, unknown>>;
  const creds: Record<string, unknown> = { accounts: {} };
  const credsAccounts = creds.accounts as Record<string, unknown>;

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

function getAccountsSection(data: Record<string, unknown>): Record<string, Record<string, unknown>> {
  return (data.accounts ?? {}) as Record<string, Record<string, unknown>>;
}

function toEntry(id: string, raw: Record<string, unknown>): AccountEntry {
  return {
    id,
    platform: (raw.platform as string) ?? '',
    label: (raw.label as string) ?? '',
    environment: (raw.environment as string) ?? '',
    enabled: (raw.enabled as boolean) ?? false,
    credentials: (raw.credentials as Record<string, string>) ?? {},
  };
}

function shortId(): string {
  return randomUUID().slice(0, 8);
}

// ── GET / — list all accounts ───────────────────────────────────────────────

accounts.get('/', (c) => {
  const data = readToml();
  const section = getAccountsSection(data);
  const entries: AccountEntry[] = Object.entries(section).map(([id, raw]) => toEntry(id, raw));
  return c.json(entries);
});

// ── POST / — create new account ─────────────────────────────────────────────

accounts.post('/', async (c) => {
  const body = await c.req.json<Record<string, unknown>>();
  const platform = body.platform as string;
  if (!platform || !VALID_PLATFORMS.has(platform)) {
    return c.json({ error: `Invalid platform. Valid: ${[...VALID_PLATFORMS].sort().join(', ')}` }, 400);
  }
  const id = shortId();
  const entry: Omit<AccountEntry, 'id'> = {
    platform,
    label: (body.label as string) ?? '',
    environment: (body.environment as string) ?? '',
    enabled: (body.enabled as boolean) ?? true,
    credentials: (body.credentials as Record<string, string>) ?? {},
  };
  const data = readToml();
  if (!data.accounts) data.accounts = {};
  (data.accounts as Record<string, unknown>)[id] = entry;
  writeToml(data);
  return c.json({ id, ...entry }, 201);
});

// ── PUT /:id — update account ───────────────────────────────────────────────

accounts.put('/:id', async (c) => {
  const id = c.req.param('id');
  const data = readToml();
  const section = getAccountsSection(data);
  if (!section[id]) return c.json({ error: 'Account not found' }, 404);

  const body = await c.req.json<Record<string, unknown>>();
  const existing = section[id];
  const updated = {
    platform: existing.platform, // platform cannot change
    label: body.label ?? existing.label,
    environment: body.environment ?? existing.environment,
    enabled: body.enabled ?? existing.enabled,
    credentials: body.credentials ?? existing.credentials,
  };
  (data.accounts as Record<string, unknown>)[id] = updated;
  writeToml(data);
  return c.json({ status: 'saved' });
});

// ── DELETE /:id ─────────────────────────────────────────────────────────────

accounts.delete('/:id', (c) => {
  const id = c.req.param('id');
  const data = readToml();
  const section = data.accounts as Record<string, unknown> | undefined;
  if (!section?.[id]) return c.json({ error: 'Account not found' }, 404);
  delete section[id];
  if (!Object.keys(section).length) delete data.accounts;
  writeToml(data);
  return c.json({ status: 'deleted' });
});

// ── POST /:id/test ──────────────────────────────────────────────────────────

accounts.post('/:id/test', async (c) => {
  const id = c.req.param('id');
  const data = readToml();
  const section = getAccountsSection(data);
  if (!section[id]) return c.json({ error: 'Account not found' }, 404);

  const account = toEntry(id, section[id]);
  if (!account.enabled) return c.json({ ok: false, detail: 'Account not enabled' });

  const creds = account.credentials;

  if (account.platform === 'etoro') {
    if (!creds.apiKey || !creds.userKey) return c.json({ ok: false, detail: 'Missing API Key or User Key' });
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
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return c.json({ ok: false, detail: `Connection failed: ${msg}` });
    }
  }

  if (account.platform === 'mt5') {
    if (!creds.login || !creds.password || !creds.server) return c.json({ ok: false, detail: 'Missing login, password, or server' });
    // MT5 bridge test: call FastAPI health endpoint
    try {
      const res = await fetch('http://localhost:8001/health', {
        signal: AbortSignal.timeout(5_000),
      });
      if (res.ok) {
        return c.json({ ok: true, detail: 'MT5 bridge reachable' });
      }
      return c.json({ ok: false, detail: `MT5 bridge returned ${res.status}` });
    } catch {
      return c.json({ ok: false, detail: 'MT5 bridge not reachable (is it running on port 8001?)' });
    }
  }

  return c.json({ ok: false, detail: 'Unknown platform' });
});

// ── GET /:id/info — fetch live account info (portfolio, PnL) ────────────────

accounts.get('/:id/info', async (c) => {
  const id = c.req.param('id');
  const data = readToml();
  const section = getAccountsSection(data);
  if (!section[id]) return c.json({ error: 'Account not found' }, 404);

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

      let pnlData: unknown = null;
      let pnlEnv = '';

      // The user key is tied to one environment; the other will 401/403
      for (const [env, result] of [['demo', pnlDemo], ['real', pnlReal]] as const) {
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
      } catch {
        // If probe fails, leave as false (unknown → assume readwrite)
      }

      // Enrich positions & orders with instrument names
      const pnl = pnlData as Record<string, unknown>;
      const cp = pnl.clientPortfolio as Record<string, unknown> | undefined;
      if (cp) {
        const imap = await getInstrumentMap(headers);
        if (imap.size > 0) {
          enrichPositions((cp.positions as Array<Record<string, unknown>>) ?? [], imap);
          enrichOrders((cp.orders as Array<Record<string, unknown>>) ?? [], imap);
          enrichOrders((cp.stockOrders as Array<Record<string, unknown>>) ?? [], imap);
          enrichOrders((cp.entryOrders as Array<Record<string, unknown>>) ?? [], imap);
          // Also enrich mirror positions
          for (const m of (cp.mirrors as Array<Record<string, unknown>>) ?? []) {
            enrichPositions((m.positions as Array<Record<string, unknown>>) ?? [], imap);
          }
        }
      }

      return c.json({ environment: pnlEnv, readonly, pnl: pnlData });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return c.json({ error: `eToro API error: ${msg}` }, 502);
    }
  }

  if (account.platform === 'mt5') {
    return c.json({ error: 'MT5 account info not yet implemented' }, 501);
  }

  return c.json({ error: 'Unknown platform' }, 400);
});

export default accounts;
