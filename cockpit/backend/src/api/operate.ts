/**
 * Operate API — autonomous trading sessions.
 *
 * Operate is real-trading only. The session always places live orders against
 * the chosen account; whether those orders hit a demo or real broker is a
 * property of the account itself, not a per-session toggle.
 *
 * The live engine is controlled through this module:
 * lifecycle endpoints (start / pause / resume / stop / flatten), risk hot-edit,
 * persistence to logs/operate/index.json, and cockpit-restart rescue.
 */

import { Hono } from 'hono';
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { getSettings } from '../config.js';
import { getOperateManager } from '../operate/manager.js';
import { loadAccount } from '../operate/account-loader.js';
import { preflightAutonomousStrategy } from '../operate/strategy-loader.js';
import type { Timeframe } from '../operate/types.js';
import { TIMEFRAME_MS } from '../operate/types.js';
import { validateRisk } from '../operate/runner.js';
import { emitOperateAlert } from '../operate/alerts.js';

export type OperateStatus =
  | 'idle'
  | 'starting'
  | 'running'
  | 'paused'
  | 'stopping'
  | 'stopped'
  | 'error';

export interface OperateSessionRisk {
  maxRiskPctPerTrade: number;
  maxOpenPositions: number;
  maxDailyLossPct: number;
}

export interface OperateSessionSummary {
  id: string;
  accountId: string;
  status: OperateStatus;
  startedAt?: string;
  stoppedAt?: string;
  strategyFile: string;
  instruments: string[];
  /** Candle timeframe for the live engine. Defaults to M5 if absent (legacy sessions). */
  timeframe?: Timeframe;
  risk: OperateSessionRisk;
  metrics: {
    realizedPnl: number;
    unrealizedPnl: number;
    ordersSent: number;
    signalsTaken: number;
  };
  lastError?: { code: string; message: string; at: string };
  /**
   * Wall-clock ms since epoch of the most recent quote tick observed by the
   * runner. Used by the UI to render a STALE ribbon (> 5 s without ticks).
   * Absent for sessions that never started or for non-streaming platforms.
   */
  lastTickAt?: number;
  /**
   * Records the requested action, not its success. Failed flatten leaves the
   * session in error with reconciliationRequired=true.
   */
  flattenRequested?: boolean;
  /** SHA-256 of the strategy file content captured at session start. */
  strategyHash?: string;
  /** SHA-256 of the freshly generated strategy code, not a disk JS file. */
  strategyCodeHash?: string;
  /** Exact runtime module shared by the compiler output and live runner. */
  strategyRuntimePath?: string;
  /** Set transiently on every GET when the on-disk file differs from `strategyHash`. */
  strategyDrift?: boolean;
  /** Only v1 sessions have broker-verifiable ownership tokens. */
  ownershipVersion?: 1;
  brokerIdentity?: { login: number; server: string };
  platform?: 'mt5' | 'etoro';
  environment?: string;
  accountCurrency?: string;
  /** Blocks new sessions until broker exposure has been reconciled. */
  reconciliationRequired?: boolean;
  metricsUpdatedAt?: string;
}

export interface CreateOperateSessionBody {
  accountId: string;
  strategyFile: string;
  instruments: string[];
  timeframe?: Timeframe;
  risk: OperateSessionRisk;
}

export interface StopOperateSessionBody {
  flatten?: boolean;
}

const operate = new Hono();
operate.onError((err, c) => c.json({ error: err.message }, 500));

// In-memory store, hydrated from logs/operate/index.json on first access and
// flushed back to disk after every mutation.
const SESSIONS = new Map<string, OperateSessionSummary>();
let storeLoaded = false;

function storePath(): string {
  return resolve(getSettings().workspaceRoot, 'logs/operate/index.json');
}

function loadStore(): void {
  if (storeLoaded) return;
  ensureManagerInit();
  const file = storePath();
  if (!existsSync(file)) {
    storeLoaded = true;
    return;
  }
  try {
    const raw = readFileSync(file, 'utf-8');
    const data = JSON.parse(raw) as { sessions?: OperateSessionSummary[] };
    if (!Array.isArray(data.sessions) || data.sessions.some(s => !s || typeof s.id !== 'string' || typeof s.accountId !== 'string')) {
      throw new Error('Invalid Operate session store');
    }
    const now = new Date().toISOString();
    let rescued = false;
    for (const s of data.sessions) {
      // Process exit cannot prove that broker-held exposure was closed.
      if (s.status === 'starting' || s.status === 'running' || s.status === 'paused' || s.status === 'stopping') {
        s.status = 'error';
        s.reconciliationRequired = true;
        rescued = true;
        s.stoppedAt = s.stoppedAt ?? now;
        s.lastError = {
          code: 'cockpit-restart',
          message: 'Cockpit restarted. Broker positions/orders may still be open; reconcile or flatten before trading again.',
          at: now,
        };
      }
      SESSIONS.set(s.id, s);
    }
    if (rescued) saveStore();
    if (rescued) {
      for (const session of SESSIONS.values()) {
        if (session.lastError?.code === 'cockpit-restart' && session.lastError.at === now) {
          emitOperateAlert(session, 'operate.interrupted', 'Operate interrupted by restart',
            session.lastError.message, { reconciliationRequired: true });
        }
      }
    }
    storeLoaded = true;
  } catch (err) {
    SESSIONS.clear();
    throw new Error(`Cannot load Operate session store: ${(err as Error).message}`);
  }
}

function saveStore(): void {
  const file = storePath();
  mkdirSync(dirname(file), { recursive: true });
  const next = `${file}.next`;
  writeFileSync(next, JSON.stringify({ sessions: Array.from(SESSIONS.values()) }, null, 2), 'utf-8');
  renameSync(next, file);
}

function isActive(s: OperateSessionSummary): boolean {
  return s.status === 'running' || s.status === 'starting' || s.status === 'paused' || s.status === 'stopping';
}

// Wire the live-session manager once. Both `getSession` and `persist` close
// over the local SESSIONS / saveStore so the runner can mutate sessions in
// place and trigger a flush.
let managerInitialised = false;
function ensureManagerInit(): void {
  if (managerInitialised) return;
  managerInitialised = true;
  getOperateManager().init({
    getSession: (id) => SESSIONS.get(id),
    persist: () => saveStore(),
  });
}

/** Compute SHA-256 of `scripts/pines/pine/<strategyFile>`, or `undefined` if unreadable. */
function hashStrategyFile(strategyFile: string): string | undefined {
  if (!strategyFile) return undefined;
  const file = resolve(getSettings().workspaceRoot, 'scripts/pines/pine', strategyFile.replace(/\.js$/i, '.pine'));
  if (!existsSync(file)) return undefined;
  try {
    return createHash('sha256').update(readFileSync(file)).digest('hex');
  } catch {
    return undefined;
  }
}

/** Compute strategy-drift flag for active sessions. Read-only on the entity. */
function withDrift(s: OperateSessionSummary): OperateSessionSummary {
  if (!isActive(s) || !s.strategyHash) return s;
  const current = hashStrategyFile(s.strategyFile);
  if (!current) return { ...s, strategyDrift: true };
  return { ...s, strategyDrift: current !== s.strategyHash };
}

operate.get('/sessions', (c) => {
  return c.json({ sessions: listOperateSessions() });
});

export function listOperateSessions(): OperateSessionSummary[] {
  loadStore();
  return Array.from(SESSIONS.values()).map(s => structuredClone(withDrift(s)));
}

/**
 * Read-only preflight for a strategy file. The wizard calls this on strategy
 * selection so the user gets immediate feedback ("SL guard OK" vs a detailed
 * list of unprotected entries with line numbers) without having to submit a
 * doomed start request and parse a 502.
 */
operate.get('/preflight', (c) => {
  const strategyFile = c.req.query('strategyFile');
  if (!strategyFile || !validStrategyFile(strategyFile)) {
    return c.json({ error: 'A strategy filename (.pine or .js, without directories) is required' }, 400);
  }
  const stem = strategyFile.replace(/\.(pine|js)$/i, '');
  const pinePath = resolve(getSettings().workspaceRoot, 'scripts/pines/pine', `${stem}.pine`);
  const result = preflightAutonomousStrategy(pinePath);
  return c.json({ strategyFile, pinePath, ...result });
});

operate.post('/sessions', async (c) => {
  loadStore();
  let body: CreateOperateSessionBody;
  try {
    body = await c.req.json<CreateOperateSessionBody>();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }

  if (!body || typeof body.accountId !== 'string' || !body.accountId.trim() ||
      typeof body.strategyFile !== 'string' || !validStrategyFile(body.strategyFile)) {
    return c.json({ error: 'Missing required fields: accountId, strategyFile' }, 400);
  }
  if (!Array.isArray(body.instruments) || body.instruments.length === 0) {
    return c.json({ error: 'At least one instrument is required' }, 400);
  }
  if (body.instruments.some(s => typeof s !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._#+-]{0,99}$/.test(s)) ||
      new Set(body.instruments).size !== body.instruments.length) {
    return c.json({ error: 'Instruments must be unique non-empty broker symbols' }, 400);
  }
  if (body.timeframe !== undefined && !Object.hasOwn(TIMEFRAME_MS, body.timeframe)) {
    return c.json({ error: 'Unsupported candle timeframe' }, 400);
  }
  if (body.risk !== undefined && (!body.risk || typeof body.risk !== 'object' || Array.isArray(body.risk))) {
    return c.json({ error: 'risk must be an object' }, 400);
  }
  const risk = {
    maxRiskPctPerTrade: body.risk?.maxRiskPctPerTrade === undefined ? 1 : body.risk.maxRiskPctPerTrade,
    maxOpenPositions: body.risk?.maxOpenPositions === undefined ? 3 : body.risk.maxOpenPositions,
    maxDailyLossPct: body.risk?.maxDailyLossPct === undefined ? 3 : body.risk.maxDailyLossPct,
  };
  try { validateRisk(risk); } catch (err) { return c.json({ error: (err as Error).message }, 400); }

  // One active session per account (design §5.3).
  const existing = Array.from(SESSIONS.values()).find(
    (s) => s.accountId === body.accountId && (isActive(s) || s.reconciliationRequired),
  );
  if (existing) {
    return c.json({ error: 'This account has an active session or unreconciled broker exposure' }, 409);
  }

  const session: OperateSessionSummary = {
    id: randomUUID(),
    accountId: body.accountId,
    status: 'starting',
    startedAt: new Date().toISOString(),
    strategyFile: body.strategyFile,
    instruments: body.instruments,
    timeframe: body.timeframe ?? 'M5',
    risk,
    ownershipVersion: 1,
    metrics: { realizedPnl: 0, unrealizedPnl: 0, ordersSent: 0, signalsTaken: 0 },
    strategyHash: hashStrategyFile(body.strategyFile),
  };
  SESSIONS.set(session.id, session);
  saveStore();

  // Hand over to the live engine. If start fails, the manager already
  // marked the session 'error' with lastError. We surface 502 so the
  // wizard can show the broker reason inline.
  try {
    await getOperateManager().startSession(session, session.timeframe ?? 'M5');
  } catch (err) {
    session.status = 'error';
    session.lastError = { code: 'start-failed', message: (err as Error).message, at: new Date().toISOString() };
    saveStore();
    return c.json(
      {
        error: (err as Error).message,
        session,
      },
      502,
    );
  }
  return c.json({ session }, 201);
});

operate.post('/sessions/:id/pause', (c) => {
  loadStore();
  const s = SESSIONS.get(c.req.param('id'));
  if (!s) return c.json({ error: 'Session not found' }, 404);
  if (s.status !== 'running' && s.status !== 'starting') {
    return c.json({ error: `Cannot pause a session in status ${s.status}` }, 409);
  }
  if (!getOperateManager().pauseSession(s.id)) {
    return c.json({ error: 'Session runner is unavailable; reconcile before continuing' }, 409);
  }
  return c.json({ session: s });
});

operate.post('/sessions/:id/resume', async (c) => {
  loadStore();
  const s = SESSIONS.get(c.req.param('id'));
  if (!s) return c.json({ error: 'Session not found' }, 404);
  if (s.status !== 'paused') {
    return c.json({ error: `Cannot resume a session in status ${s.status}` }, 409);
  }
  try {
    if (!await getOperateManager().resumeSession(s.id)) {
      return c.json({ error: 'Session runner is unavailable; reconcile before continuing' }, 409);
    }
  } catch (err) {
    return c.json({ error: (err as Error).message, session: s }, 409);
  }
  return c.json({ session: s });
});

operate.post('/sessions/:id/stop', async (c) => {
  loadStore();
  const s = SESSIONS.get(c.req.param('id'));
  if (!s) return c.json({ error: 'Session not found' }, 404);
  let body: StopOperateSessionBody = {};
  const raw = await c.req.text();
  try { body = raw.trim() ? JSON.parse(raw) : {}; }
  catch { return c.json({ error: 'Invalid JSON body' }, 400); }
  if (!body || typeof body !== 'object' || Array.isArray(body) || (body.flatten !== undefined && typeof body.flatten !== 'boolean')) {
    return c.json({ error: 'flatten must be a boolean' }, 400);
  }
  s.flattenRequested = body.flatten === true;
  s.status = 'stopping';
  saveStore();
  try {
    await getOperateManager().stopSession(s.id, body.flatten === true);
  } catch (err) {
    s.status = 'error';
    s.reconciliationRequired = true;
    s.lastError = { code: 'stop-failed', message: (err as Error).message, at: new Date().toISOString() };
    emitOperateAlert(s, 'operate.failed', 'Operate stop failed', s.lastError.message, { code: 'stop-failed' });
    saveStore();
    return c.json({ error: s.lastError.message, session: s }, 502);
  }
  s.status = 'stopped';
  s.stoppedAt = new Date().toISOString();
  saveStore();
  return c.json({ session: s });
});

/**
 * Hot-edit of soft risk parameters. The strategy file and per-trade risk are
 * frozen at session start (changes require stop / restart).
 */
operate.patch('/sessions/:id/risk', async (c) => {
  loadStore();
  const s = SESSIONS.get(c.req.param('id'));
  if (!s) return c.json({ error: 'Session not found' }, 404);
  let body: Partial<OperateSessionRisk>;
  try {
    body = await c.req.json<Partial<OperateSessionRisk>>();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => !['maxOpenPositions', 'maxDailyLossPct'].includes(key))) {
    return c.json({ error: 'Only maxOpenPositions and maxDailyLossPct can be changed' }, 400);
  }
  const updated = { ...s.risk, ...body };
  try { validateRisk(updated); } catch (err) { return c.json({ error: (err as Error).message }, 400); }
  s.risk = updated;
  // maxRiskPctPerTrade is intentionally not mutable here — design §4.2.
  saveStore();
  return c.json({ session: s });
});

/**
 * Read the session's events.jsonl. Returns an array of parsed events plus
 * the absolute on-disk path so the UI can hint at log location. Used by the
 * Open Report dialog and the equity drawer. Lines that fail to parse are
 * skipped (writer is append-only, so a partial last line can occur).
 */
operate.get('/sessions/:id/events', (c) => {
  loadStore();
  const s = SESSIONS.get(c.req.param('id'));
  if (!s) return c.json({ error: 'Session not found' }, 404);
  const account = loadAccount(s.accountId);
  if (!account) return c.json({ error: 'Account not found' }, 404);
  const path = resolve(
    getSettings().workspaceRoot,
    'logs',
    account.platform,
    account.environment,
    'operate',
    s.accountId,
    s.id,
    'events.jsonl',
  );
  if (!existsSync(path)) {
    return c.json({ path, events: [] });
  }
  const raw = readFileSync(path, 'utf-8');
  const events: Record<string, unknown>[] = [];
  for (const line of raw.split('\n')) {
    if (!line.trim()) continue;
    try {
      events.push(JSON.parse(line));
    } catch {
      // Skip partial / malformed line.
    }
  }
  return c.json({ path, events });
});

export default operate;

function validStrategyFile(file: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9_. -]*\.(pine|js)$/i.test(file);
}
