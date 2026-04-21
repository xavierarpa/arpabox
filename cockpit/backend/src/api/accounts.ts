/** Accounts API — manage platform account configurations (ID-based, multi-account). */

import { Hono } from 'hono';
import { readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { parse as parseToml, stringify as stringifyToml } from 'smol-toml';
import { getSettings, resetSettings } from '../config.js';
import { credentialsConfigPath, loadMergedWorkspaceConfig, localConfigPath } from '../config-files.js';
import { getTerminalManager } from '../mt5/manager-singleton.js';
import { bridgeCall, bridgePost, autoConnect } from '../mt5/index.js';
import type { AccountInfoResponse, PositionResponse, OrderResponse } from '../mt5/types.js';

interface Mt5DealHistoryResponse {
  ticket: number;
  symbol: string;
  type: 'buy' | 'sell' | 'other';
  entry: 'in' | 'out' | 'inout' | 'other';
  volume: number;
  price: number;
  profit: number;
  swap: number;
  commission: number;
  magic: number;
  comment: string;
  time: number;
}

const accounts = new Hono();

const VALID_PLATFORMS = new Set(['etoro', 'mt5']);

/** Credential keys whose values must never leave the backend in list/detail responses. */
const SENSITIVE_KEYS = new Set(['password', 'apiKey', 'userKey', 'bridgeAuthToken']);
const MASK = '••••••••';

function redactCredentials(creds: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(creds)) {
    out[k] = SENSITIVE_KEYS.has(k) && v ? MASK : v;
  }
  return out;
}

function unredactCredentials(
  incoming: Record<string, string>,
  existing: Record<string, string>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(incoming)) {
    out[k] = v === MASK ? (existing[k] ?? '') : v;
  }
  return out;
}

// ── eToro Instrument Cache ──────────────────────────────────────────────────

interface InstrumentInfo {
  symbolFull: string;
  instrumentDisplayName: string;
}

type EtoroEnvironment = 'demo' | 'real';

interface EtoroClosedTrade {
  id: number;
  symbolFull: string;
  instrumentDisplayName: string;
  isBuy: boolean;
  amount: number;
  openRate: number;
  closeRate: number;
  netProfit: number;
  totalFees: number;
  openDateTime: string;
  closeDateTime: string;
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

function buildEtoroHeaders(creds: Record<string, string>): Record<string, string> {
  return {
    'x-request-id': randomUUID(),
    'x-api-key': creds.apiKey,
    'x-user-key': creds.userKey,
  };
}

async function fetchEtoroPnlForEnvironment(
  headers: Record<string, string>,
  env: EtoroEnvironment,
): Promise<Response> {
  return fetch(`https://public-api.etoro.com/api/v1/trading/info/${env}/pnl`, {
    headers: { ...headers, 'x-request-id': randomUUID() },
    signal: AbortSignal.timeout(15_000),
  });
}

async function detectEtoroEnvironmentAndPnl(
  headers: Record<string, string>,
): Promise<{ env: EtoroEnvironment; pnlData: Record<string, unknown> } | null> {
  const [pnlDemo, pnlReal] = await Promise.allSettled([
    fetchEtoroPnlForEnvironment(headers, 'demo'),
    fetchEtoroPnlForEnvironment(headers, 'real'),
  ]);

  for (const [env, result] of [['demo', pnlDemo], ['real', pnlReal]] as const) {
    if (result.status === 'fulfilled' && result.value.ok) {
      return { env, pnlData: (await result.value.json()) as Record<string, unknown> };
    }
  }

  return null;
}

async function detectEtoroReadonly(headers: Record<string, string>): Promise<boolean> {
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
    return probeRes.status === 403;
  } catch {
    return false;
  }
}

async function fetchEtoroTradeHistory(headers: Record<string, string>): Promise<unknown> {
  const res = await fetch('https://public-api.etoro.com/api/v1/trading/info/trade/history', {
    headers: { ...headers, 'x-request-id': randomUUID() },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`eToro trade history failed (${res.status}): ${body.slice(0, 200)}`);
  }
  return res.json();
}

function firstObjectArray(value: unknown, depth = 0): Array<Record<string, unknown>> {
  if (depth > 4 || value == null) return [];
  if (Array.isArray(value)) {
    return value.filter((item): item is Record<string, unknown> => !!item && typeof item === 'object');
  }
  if (typeof value !== 'object') return [];

  const obj = value as Record<string, unknown>;
  for (const key of ['trades', 'items', 'history', 'data', 'results']) {
    const nested = obj[key];
    if (Array.isArray(nested)) {
      return nested.filter((item): item is Record<string, unknown> => !!item && typeof item === 'object');
    }
  }
  for (const nested of Object.values(obj)) {
    const found = firstObjectArray(nested, depth + 1);
    if (found.length) return found;
  }
  return [];
}

function pickNumber(source: Record<string, unknown>, keys: string[]): number {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value);
  }
  return 0;
}

function pickString(source: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'string' && value.trim() !== '') return value;
  }
  return '';
}

function pickBool(source: Record<string, unknown>, keys: string[]): boolean | null {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'boolean') return value;
  }
  return null;
}

function normalizeEtoroClosedTrades(history: unknown, imap: Map<number, InstrumentInfo>): EtoroClosedTrade[] {
  const trades = firstObjectArray(history);
  return trades.map((trade) => {
    const instrumentId = pickNumber(trade, ['instrumentID', 'instrumentId']);
    const info = imap.get(instrumentId);
    const amount = pickNumber(trade, ['amount', 'investedAmount', 'initialAmountInDollars']);
    const netProfit = pickNumber(trade, ['netProfit', 'profit', 'closedProfit', 'pnl', 'netPnL']);
    const totalFees = pickNumber(trade, ['totalFees', 'fees', 'commission', 'totalExternalFees']);
    const isBuy = pickBool(trade, ['isBuy']) ?? (pickString(trade, ['side', 'type']).toLowerCase() !== 'sell');
    return {
      id: pickNumber(trade, ['positionID', 'positionId', 'tradeID', 'tradeId', 'id', 'orderID', 'orderId']),
      symbolFull: pickString(trade, ['symbolFull', 'internalSymbolFull', 'symbol']) || info?.symbolFull || `#${instrumentId}`,
      instrumentDisplayName: pickString(trade, ['instrumentDisplayName', 'instrumentName']) || info?.instrumentDisplayName || `#${instrumentId}`,
      isBuy,
      amount,
      openRate: pickNumber(trade, ['openRate', 'openPrice', 'rateOpen']),
      closeRate: pickNumber(trade, ['closeRate', 'closePrice', 'rateClose']),
      netProfit,
      totalFees,
      openDateTime: pickString(trade, ['openDateTime', 'openedAt', 'openTime', 'creationTime']),
      closeDateTime: pickString(trade, ['closeDateTime', 'closedAt', 'closeTime', 'closingTime']),
    };
  }).filter((trade) => trade.closeDateTime || trade.netProfit || trade.amount || trade.id)
    .sort((left, right) => String(right.closeDateTime).localeCompare(String(left.closeDateTime)))
    .slice(0, 100);
}

function extractEtoroPositionIds(pnlData: Record<string, unknown>): number[] {
  const cp = pnlData.clientPortfolio as Record<string, unknown> | undefined;
  if (!cp) return [];

  const positionIds: number[] = [];
  for (const pos of (cp.positions as Array<Record<string, unknown>>) ?? []) {
    const positionId = Number(pos.positionID);
    if (Number.isFinite(positionId)) positionIds.push(positionId);
  }
  for (const mirror of (cp.mirrors as Array<Record<string, unknown>>) ?? []) {
    for (const pos of (mirror.positions as Array<Record<string, unknown>>) ?? []) {
      const positionId = Number(pos.positionID);
      if (Number.isFinite(positionId)) positionIds.push(positionId);
    }
  }

  return positionIds;
}

async function closeEtoroPosition(
  headers: Record<string, string>,
  env: EtoroEnvironment,
  positionId: number,
  unitsToDeduct?: number,
): Promise<void> {
  const res = await fetch(
    `https://public-api.etoro.com/api/v1/trading/execution/${env}/market-close-orders/positions/${positionId}`,
    {
      method: 'POST',
      headers: {
        ...headers,
        'x-request-id': randomUUID(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ UnitsToDeduct: unitsToDeduct ?? null }),
      signal: AbortSignal.timeout(20_000),
    },
  );

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`eToro close failed (${res.status}): ${body.slice(0, 200)}`);
  }
}

async function cancelEtoroOrder(
  headers: Record<string, string>,
  env: EtoroEnvironment,
  orderId: number,
): Promise<void> {
  const paths = [
    `https://public-api.etoro.com/api/v1/trading/execution/${env}/market-open-orders/${orderId}`,
    `https://public-api.etoro.com/api/v1/trading/execution/${env}/limit-orders/${orderId}`,
    `https://public-api.etoro.com/api/v1/trading/execution/${env}/market-close-orders/${orderId}`,
  ];

  let lastError = 'eToro order cancellation failed';
  for (const path of paths) {
    const res = await fetch(path, {
      method: 'DELETE',
      headers: { ...headers, 'x-request-id': randomUUID() },
      signal: AbortSignal.timeout(20_000),
    });
    if (res.ok) return;
    const body = await res.text().catch(() => '');
    lastError = `eToro cancel failed (${res.status}): ${body.slice(0, 200)}`;
    if (![400, 404].includes(res.status)) break;
  }

  throw new Error(lastError);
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
  return localConfigPath(getSettings().workspaceRoot);
}

function credentialsPath(): string {
  return credentialsConfigPath(getSettings().workspaceRoot);
}

function readToml(): Record<string, unknown> {
  const data = loadMergedWorkspaceConfig(getSettings().workspaceRoot);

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
  } else if (existsSync(credentialsPath())) {
    rmSync(credentialsPath(), { force: true });
  }
  resetSettings();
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

function clearMt5BridgeMetadata(creds: Record<string, string>): Record<string, string> {
  const next = { ...creds };
  delete next.bridgePort;
  delete next.bridgeAuthToken;
  return next;
}

function hasMt5AutoConnectCredentials(creds: Record<string, string>): boolean {
  return !!creds.login && !!creds.server && !!creds.password;
}

function mt5ConnectionChanged(
  existing: Record<string, string>,
  next: Record<string, string>,
): boolean {
  return existing.login !== next.login
    || existing.server !== next.server
    || existing.password !== next.password;
}

async function stopManagedMt5Account(accountId: string, deletePortable = false): Promise<void> {
  const tm = getTerminalManager();
  await tm.remove(accountId, { deletePortable });
}

async function autoConnectMt5Account(accountId: string, creds: Record<string, string>): Promise<{
  ok: boolean;
  detail: string;
  method?: string;
  port?: number;
}> {
  if (!hasMt5AutoConnectCredentials(creds)) {
    return { ok: false, detail: 'Missing password for automatic MT5 provisioning' };
  }

  return autoConnect(accountId, parseInt(creds.login, 10), creds.server, creds.password);
}

// ── GET / — list all accounts ───────────────────────────────────────────────

accounts.get('/', (c) => {
  const data = readToml();
  const section = getAccountsSection(data);
  const entries: AccountEntry[] = Object.entries(section).map(([id, raw]) => {
    const e = toEntry(id, raw);
    e.credentials = redactCredentials(e.credentials);
    return e;
  });
  return c.json(entries);
});

// ── GET /raw/:id — load a single account with raw credentials ───────────────

accounts.get('/raw/:id', (c) => {
  const id = c.req.param('id');
  const data = readToml();
  const section = getAccountsSection(data);
  if (!section[id]) return c.json({ error: 'Account not found' }, 404);
  return c.json(toEntry(id, section[id]));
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

  let bridge: { ok: boolean; detail: string; method?: string; port?: number } | undefined;
  if (entry.platform === 'mt5' && entry.enabled) {
    try {
      bridge = await autoConnectMt5Account(id, entry.credentials);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      bridge = { ok: false, detail: `Automatic MT5 connection failed: ${msg}` };
    }
  }

  return c.json({ id, ...entry, bridge }, 201);
});

// ── PUT /:id — update account ───────────────────────────────────────────────

accounts.put('/:id', async (c) => {
  const id = c.req.param('id');
  const data = readToml();
  const section = getAccountsSection(data);
  if (!section[id]) return c.json({ error: 'Account not found' }, 404);

  const body = await c.req.json<Record<string, unknown>>();
  const existing = section[id];
  const existingCreds = (existing.credentials as Record<string, string>) ?? {};
  const incomingCreds = (body.credentials as Record<string, string>) ?? existingCreds;
  const nextCreds = unredactCredentials(incomingCreds, existingCreds);
  const shouldReconnectMt5 = existing.platform === 'mt5' && mt5ConnectionChanged(existingCreds, nextCreds);
  const enabled = (body.enabled as boolean) ?? (existing.enabled as boolean);
  const updated = {
    platform: existing.platform, // platform cannot change
    label: body.label ?? existing.label,
    environment: body.environment ?? existing.environment,
    enabled,
    credentials: existing.platform === 'mt5' && (!enabled || shouldReconnectMt5)
      ? clearMt5BridgeMetadata(nextCreds)
      : nextCreds,
  };

  if (existing.platform === 'mt5' && (!enabled || shouldReconnectMt5)) {
    await stopManagedMt5Account(id);
  }

  (data.accounts as Record<string, unknown>)[id] = updated;
  writeToml(data);

  let bridge: { ok: boolean; detail: string; method?: string; port?: number } | undefined;
  if (existing.platform === 'mt5' && enabled) {
    try {
      bridge = await autoConnectMt5Account(id, updated.credentials as Record<string, string>);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      bridge = { ok: false, detail: `Automatic MT5 connection failed: ${msg}` };
    }
  }

  return c.json({ status: 'saved', bridge });
});

// ── DELETE /:id ─────────────────────────────────────────────────────────────

accounts.delete('/:id', async (c) => {
  const id = c.req.param('id');
  const data = readToml();
  const section = data.accounts as Record<string, unknown> | undefined;
  if (!section?.[id]) return c.json({ error: 'Account not found' }, 404);

  const account = toEntry(id, section[id] as Record<string, unknown>);
  if (account.platform === 'mt5') {
    await stopManagedMt5Account(id, true);
  }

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
    if (!creds.login || !creds.server) return c.json({ ok: false, detail: 'Missing login or server' });
    try {
      const result = await autoConnect(id, parseInt(creds.login, 10), creds.server, creds.password);
      if (!result.ok) return c.json({ ok: false, detail: result.detail });
      return c.json({ ok: true, detail: `Connected (${result.method}): port ${result.port}` });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return c.json({ ok: false, detail: `MT5 bridge error: ${msg}` });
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
    const headers = buildEtoroHeaders(creds);
    try {
      const resolved = await detectEtoroEnvironmentAndPnl(headers);
      if (!resolved) {
        return c.json({ error: 'Could not fetch PnL data from eToro' }, 502);
      }
      const { env: pnlEnv, pnlData } = resolved;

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
      const readonly = await detectEtoroReadonly(headers);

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
    if (!creds.login || !creds.server) {
      return c.json({ error: 'Missing MT5 credentials (login, server)' }, 400);
    }
    try {
      // Auto-connect: detect running EA or provision a portable terminal
      const connectResult = await autoConnect(id, parseInt(creds.login, 10), creds.server, creds.password);
      if (!connectResult.ok) {
        return c.json({ error: connectResult.detail }, 503);
      }

      const tm = getTerminalManager();
      const instance = tm.getInstance(id);
      if (!instance || (instance.status !== 'running' && instance.status !== 'unhealthy')) {
        return c.json({ error: 'Terminal not running after auto-connect.' }, 503);
      }

      // Fetch account info, positions, and orders in parallel via EA bridge
      const historyFrom = Math.floor(Date.now() / 1000) - (30 * 24 * 60 * 60);
      const [accountInfo, positions, orders, deals] = await Promise.all([
        bridgeCall<AccountInfoResponse>(instance, '/api/account-info'),
        bridgeCall<PositionResponse[]>(instance, '/api/positions'),
        bridgeCall<OrderResponse[]>(instance, '/api/orders'),
        bridgeCall<Mt5DealHistoryResponse[]>(instance, `/api/history/deals?from=${historyFrom}`),
      ]);

      const closedDeals = (deals ?? [])
        .filter((deal) => deal.entry === 'out' || deal.entry === 'inout')
        .sort((left, right) => right.time - left.time)
        .slice(0, 100);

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
      const readonly = !accountInfo.trade_allowed;

      return c.json({
        platform: 'mt5',
        environment: detectedEnv,
        readonly,
        accountInfo: {
          login: accountInfo.login,
          balance: accountInfo.balance,
          equity: accountInfo.equity,
          margin: accountInfo.margin,
          marginFree: accountInfo.free_margin,
          marginLevel: accountInfo.margin_level,
          currency: accountInfo.currency,
          server: accountInfo.server,
          leverage: accountInfo.leverage,
          tradeAllowed: accountInfo.trade_allowed,
        },
        positions: (positions ?? []).map((p) => ({
          ticket: p.ticket,
          symbol: p.symbol,
          type: p.type,
          volume: p.volume,
          priceOpen: p.open_price,
          priceCurrent: p.current_price,
          sl: p.sl,
          tp: p.tp,
          profit: p.profit,
          swap: p.swap,
          commission: 0,
          magic: p.magic,
          comment: p.comment,
          time: p.open_time,
        })),
        orders: (orders ?? []).map((o) => ({
          ticket: o.ticket,
          symbol: o.symbol,
          type: o.type,
          volumeInitial: o.volume_initial,
          volumeCurrent: o.volume_current,
          priceOpen: o.open_price,
          sl: o.sl,
          tp: o.tp,
          magic: o.magic,
          comment: o.comment,
          time: o.time_setup,
        })),
        closedDeals: closedDeals.map((deal) => ({
          ticket: deal.ticket,
          symbol: deal.symbol,
          type: deal.type,
          entry: deal.entry,
          volume: deal.volume,
          price: deal.price,
          profit: deal.profit,
          swap: deal.swap,
          commission: deal.commission,
          net: deal.profit + deal.swap + deal.commission,
          magic: deal.magic,
          comment: deal.comment,
          time: deal.time,
        })),
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return c.json({ error: `MT5 bridge error: ${msg}` }, 502);
    }
  }

  return c.json({ error: 'Unknown platform' }, 400);
});

// ── POST /:id/close-position — close a single MT5 position ─────────────────

accounts.post('/:id/close-position', async (c) => {
  const id = c.req.param('id');
  const { ticket, unitsToDeduct } = await c.req.json<{ ticket: number; unitsToDeduct?: number }>();
  if (!ticket) return c.json({ error: 'ticket required' }, 400);

  const data = readToml();
  const section = getAccountsSection(data);
  if (!section[id]) return c.json({ error: 'Account not found' }, 404);
  const account = toEntry(id, section[id]);

  if (account.platform === 'etoro') {
    const creds = account.credentials;
    if (!creds.apiKey || !creds.userKey) {
      return c.json({ error: 'Missing API Key or User Key' }, 400);
    }

    const headers = buildEtoroHeaders(creds);
    const env = (account.environment === 'demo' || account.environment === 'real')
      ? account.environment as EtoroEnvironment
      : (await detectEtoroEnvironmentAndPnl(headers))?.env;

    if (!env) {
      return c.json({ error: 'Could not detect eToro environment' }, 502);
    }

    if (await detectEtoroReadonly(headers)) {
      return c.json({ error: 'eToro account is read-only' }, 403);
    }

    try {
      await closeEtoroPosition(headers, env, ticket, unitsToDeduct);
      return c.json({ ok: true });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return c.json({ error: msg }, 500);
    }
  }

  const tm = getTerminalManager();
  const instance = tm.getInstance(id);
  if (!instance || (instance.status !== 'running' && instance.status !== 'unhealthy')) {
    return c.json({ error: 'Terminal not running' }, 503);
  }

  try {
    const result = await bridgePost<{ ok: boolean; failed?: number; code?: number }>(
      instance, '/api/close-position', { ticket },
    );
    return c.json(result);
  } catch (err: unknown) {
    return c.json({ error: String(err) }, 500);
  }
});

// ── POST /:id/close-all — close all open MT5 positions ──────────────────────

accounts.post('/:id/close-all', async (c) => {
  const id = c.req.param('id');

  const data = readToml();
  const section = getAccountsSection(data);
  if (!section[id]) return c.json({ error: 'Account not found' }, 404);
  const account = toEntry(id, section[id]);

  if (account.platform === 'etoro') {
    const creds = account.credentials;
    if (!creds.apiKey || !creds.userKey) {
      return c.json({ error: 'Missing API Key or User Key' }, 400);
    }

    const headers = buildEtoroHeaders(creds);
    const resolved = await detectEtoroEnvironmentAndPnl(headers);
    if (!resolved) {
      return c.json({ error: 'Could not fetch eToro portfolio' }, 502);
    }

    if (await detectEtoroReadonly(headers)) {
      return c.json({ error: 'eToro account is read-only' }, 403);
    }

    const positionIds = extractEtoroPositionIds(resolved.pnlData);
    let failed = 0;
    for (const positionId of positionIds) {
      try {
        await closeEtoroPosition(headers, resolved.env, positionId);
      } catch {
        failed++;
      }
    }

    return c.json({ ok: failed === 0, failed });
  }

  const tm = getTerminalManager();
  const instance = tm.getInstance(id);
  if (!instance || (instance.status !== 'running' && instance.status !== 'unhealthy')) {
    return c.json({ error: 'Terminal not running' }, 503);
  }

  try {
    const result = await bridgePost<{ ok: boolean; failed?: number }>(instance, '/api/close-all', {});
    return c.json(result);
  } catch (err: unknown) {
    return c.json({ error: String(err) }, 500);
  }
});

accounts.post('/:id/cancel-order', async (c) => {
  const id = c.req.param('id');
  const { orderId } = await c.req.json<{ orderId: number }>();
  if (!orderId) return c.json({ error: 'orderId required' }, 400);

  const data = readToml();
  const section = getAccountsSection(data);
  if (!section[id]) return c.json({ error: 'Account not found' }, 404);
  const account = toEntry(id, section[id]);

  if (account.platform !== 'etoro') {
    return c.json({ error: 'Order cancellation currently supported for eToro only' }, 400);
  }

  const creds = account.credentials;
  if (!creds.apiKey || !creds.userKey) {
    return c.json({ error: 'Missing API Key or User Key' }, 400);
  }

  const headers = buildEtoroHeaders(creds);
  const env = (account.environment === 'demo' || account.environment === 'real')
    ? account.environment as EtoroEnvironment
    : (await detectEtoroEnvironmentAndPnl(headers))?.env;
  if (!env) {
    return c.json({ error: 'Could not detect eToro environment' }, 502);
  }
  if (await detectEtoroReadonly(headers)) {
    return c.json({ error: 'eToro account is read-only' }, 403);
  }

  try {
    await cancelEtoroOrder(headers, env, orderId);
    return c.json({ ok: true });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return c.json({ error: msg }, 500);
  }
});

accounts.get('/:id/closed-trades', async (c) => {
  const id = c.req.param('id');
  const data = readToml();
  const section = getAccountsSection(data);
  if (!section[id]) return c.json({ error: 'Account not found' }, 404);

  const account = toEntry(id, section[id]);
  if (account.platform !== 'etoro') {
    return c.json({ error: 'Closed trades endpoint currently supported for eToro only' }, 400);
  }

  const creds = account.credentials;
  if (!creds.apiKey || !creds.userKey) {
    return c.json({ error: 'Missing API Key or User Key' }, 400);
  }

  try {
    const headers = buildEtoroHeaders(creds);
    const [history, imap] = await Promise.all([
      fetchEtoroTradeHistory(headers),
      getInstrumentMap(headers),
    ]);
    return c.json({ platform: 'etoro', trades: normalizeEtoroClosedTrades(history, imap) });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return c.json({ error: `eToro trade history error: ${msg}` }, 502);
  }
});

// ── GET /:id/report — computed account snapshot report ──────────────────────

interface ReportPosition {
  instrumentID: number;
  symbolFull: string;
  isBuy: boolean;
  amount: number;
  units: number;
  leverage: number;
  openRate: number;
  pnl: number;
  pnlPct: number;
  fees: number;
  hasSL: boolean;
  slDistance: number;
  maxLoss: number;
  openDateTime: string;
}

accounts.get('/:id/report', async (c) => {
  const id = c.req.param('id');
  const data = readToml();
  const section = getAccountsSection(data);
  if (!section[id]) return c.json({ error: 'Account not found' }, 404);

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

    let pnlData: Record<string, unknown> | null = null;
    let pnlEnv = '';
    for (const [env, result] of [['demo', pnlDemo], ['real', pnlReal]] as const) {
      if (result.status === 'fulfilled' && result.value.ok) {
        pnlData = (await result.value.json()) as Record<string, unknown>;
        pnlEnv = env;
        break;
      }
    }
    if (!pnlData) return c.json({ error: 'Could not fetch PnL data from eToro' }, 502);

    const cp = pnlData.clientPortfolio as Record<string, unknown>;
    if (!cp) return c.json({ error: 'No portfolio data' }, 502);

    // Enrich instruments
    const imap = await getInstrumentMap(headers);
    const rawPositions = (cp.positions as Array<Record<string, unknown>>) ?? [];
    enrichPositions(rawPositions, imap);

    // Also include mirror positions
    for (const m of (cp.mirrors as Array<Record<string, unknown>>) ?? []) {
      const mirrorPos = (m.positions as Array<Record<string, unknown>>) ?? [];
      enrichPositions(mirrorPos, imap);
      rawPositions.push(...mirrorPos);
    }

    // Build normalized positions
    const positions: ReportPosition[] = rawPositions.map((p) => {
      const amount = (p.amount as number) ?? 0;
      const pnl = ((p.unrealizedPnL as Record<string, number>)?.pnL) ?? 0;
      const openRate = (p.openRate as number) ?? 0;
      const closeRate = ((p.unrealizedPnL as Record<string, number>)?.closeRate) ?? openRate;
      const isBuy = p.isBuy as boolean;
      const sl = (p.stopLossRate as number) ?? 0;
      const noSL = p.isNoStopLoss as boolean;
      const hasSL = !noSL && sl > 0;
      const units = (p.units as number) ?? 0;
      const slDistance = hasSL ? Math.abs(openRate - sl) : 0;
      const maxLoss = hasSL ? slDistance * units : amount; // no SL = could lose full amount
      return {
        instrumentID: (p.instrumentID as number) ?? 0,
        symbolFull: (p.symbolFull as string) || (p.instrumentDisplayName as string) || `#${p.instrumentID}`,
        isBuy,
        amount,
        units,
        leverage: (p.leverage as number) ?? 1,
        openRate,
        pnl,
        pnlPct: amount ? (pnl / amount) * 100 : 0,
        fees: ((p.totalFees as number) ?? 0) + ((p.totalExternalFees as number) ?? 0),
        hasSL,
        slDistance,
        maxLoss,
        openDateTime: (p.openDateTime as string) ?? '',
      };
    });

    // Credit & computed values
    const credit = (cp.credit as number) ?? 0;
    let pendingOrders = 0;
    for (const o of (cp.ordersForOpen as Array<Record<string, unknown>>) ?? []) {
      if (((o.mirrorID as number) ?? 0) === 0) pendingOrders += (o.amount as number) ?? 0;
    }
    for (const o of (cp.orders as Array<Record<string, unknown>>) ?? []) {
      pendingOrders += (o.amount as number) ?? 0;
    }
    const availableCash = credit - pendingOrders;
    const totalInvested = positions.reduce((s, p) => s + p.amount, 0);
    const unrealizedPnl = positions.reduce((s, p) => s + p.pnl, 0);
    const equity = availableCash + totalInvested + unrealizedPnl;
    const totalFees = positions.reduce((s, p) => s + p.fees, 0);

    // Exposure breakdown by symbol
    const bySymbol = new Map<string, { amount: number; pnl: number; count: number; units: number }>();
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
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return c.json({ error: `Report generation failed: ${msg}` }, 502);
  }
});

export default accounts;
