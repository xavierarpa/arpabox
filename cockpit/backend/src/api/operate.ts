/**
 * Operate API — autonomous trading sessions.
 *
 * Operate is real-trading only. The session always places live orders against
 * the chosen account; whether those orders hit a demo or real broker is a
 * property of the account itself, not a per-session toggle.
 *
 * The actual trading engine (live ticks → candles → strategy → orders) is not
 * wired here yet. This module provides the full control surface around it:
 * lifecycle endpoints (start / pause / resume / stop / flatten), risk hot-edit,
 * persistence to logs/operate/index.json, and cockpit-restart rescue.
 */

import { Hono } from 'hono';
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { getSettings } from '../config.js';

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
  risk: OperateSessionRisk;
  metrics: {
    realizedPnl: number;
    unrealizedPnl: number;
    ordersSent: number;
    signalsTaken: number;
  };
  lastError?: { code: string; message: string; at: string };
  /**
   * `true` when the session was stopped with `flatten=true`. The actual
   * position-flattening happens once the OrderRouter exists; for now the flag
   * is recorded so the engine can act on it on first start-up.
   */
  flattenRequested?: boolean;
  /** SHA-256 of the strategy file content captured at session start. */
  strategyHash?: string;
  /** Set transiently on every GET when the on-disk file differs from `strategyHash`. */
  strategyDrift?: boolean;
}

export interface CreateOperateSessionBody {
  accountId: string;
  strategyFile: string;
  instruments: string[];
  risk: OperateSessionRisk;
}

export interface StopOperateSessionBody {
  flatten?: boolean;
}

const operate = new Hono();

// In-memory store, hydrated from logs/operate/index.json on first access and
// flushed back to disk after every mutation.
const SESSIONS = new Map<string, OperateSessionSummary>();
let storeLoaded = false;

function storePath(): string {
  return resolve(getSettings().workspaceRoot, 'logs/operate/index.json');
}

function loadStore(): void {
  if (storeLoaded) return;
  storeLoaded = true;
  const file = storePath();
  if (!existsSync(file)) return;
  try {
    const raw = readFileSync(file, 'utf-8');
    const data = JSON.parse(raw) as { sessions?: OperateSessionSummary[] };
    const now = new Date().toISOString();
    for (const s of data.sessions ?? []) {
      // Sessions left in transient states by a previous process are no longer
      // actually running. Mark them stopped and tag with the dedicated
      // `cockpit-restart` error code so the UI can show the restart banner.
      if (s.status === 'starting' || s.status === 'running' || s.status === 'paused' || s.status === 'stopping') {
        s.status = 'stopped';
        s.stoppedAt = s.stoppedAt ?? now;
        s.lastError = {
          code: 'cockpit-restart',
          message: 'Session was forcibly stopped because the cockpit restarted while it was running.',
          at: now,
        };
      }
      SESSIONS.set(s.id, s);
    }
  } catch (err) {
    console.error('[operate] Failed to load session store:', err);
  }
}

function saveStore(): void {
  const file = storePath();
  try {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(
      file,
      JSON.stringify({ sessions: Array.from(SESSIONS.values()) }, null, 2),
      'utf-8',
    );
  } catch (err) {
    console.error('[operate] Failed to persist session store:', err);
  }
}

function isActive(s: OperateSessionSummary): boolean {
  return s.status === 'running' || s.status === 'starting' || s.status === 'paused';
}

/** Compute SHA-256 of `scripts/pines/pine/<strategyFile>`, or `undefined` if unreadable. */
function hashStrategyFile(strategyFile: string): string | undefined {
  if (!strategyFile) return undefined;
  const file = resolve(getSettings().workspaceRoot, 'scripts/pines/pine', strategyFile);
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
  if (!current) return s;
  return { ...s, strategyDrift: current !== s.strategyHash };
}

operate.get('/sessions', (c) => {
  loadStore();
  return c.json({ sessions: Array.from(SESSIONS.values()).map(withDrift) });
});

operate.post('/sessions', async (c) => {
  loadStore();
  let body: CreateOperateSessionBody;
  try {
    body = await c.req.json<CreateOperateSessionBody>();
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }

  if (!body.accountId || !body.strategyFile) {
    return c.json({ error: 'Missing required fields: accountId, strategyFile' }, 400);
  }
  if (!Array.isArray(body.instruments) || body.instruments.length === 0) {
    return c.json({ error: 'At least one instrument is required' }, 400);
  }

  // One active session per account (design §5.3).
  const existing = Array.from(SESSIONS.values()).find(
    (s) => s.accountId === body.accountId && isActive(s),
  );
  if (existing) {
    return c.json({ error: 'This account already has an active session' }, 409);
  }

  const session: OperateSessionSummary = {
    id: randomUUID(),
    accountId: body.accountId,
    status: 'starting',
    startedAt: new Date().toISOString(),
    strategyFile: body.strategyFile,
    instruments: body.instruments,
    risk: {
      maxRiskPctPerTrade: body.risk?.maxRiskPctPerTrade ?? 1,
      maxOpenPositions: body.risk?.maxOpenPositions ?? 3,
      maxDailyLossPct: body.risk?.maxDailyLossPct ?? 3,
    },
    metrics: { realizedPnl: 0, unrealizedPnl: 0, ordersSent: 0, signalsTaken: 0 },
    strategyHash: hashStrategyFile(body.strategyFile),
  };
  SESSIONS.set(session.id, session);
  saveStore();
  return c.json({ session }, 201);
});

operate.post('/sessions/:id/pause', (c) => {
  loadStore();
  const s = SESSIONS.get(c.req.param('id'));
  if (!s) return c.json({ error: 'Session not found' }, 404);
  if (s.status !== 'running' && s.status !== 'starting') {
    return c.json({ error: `Cannot pause a session in status ${s.status}` }, 409);
  }
  s.status = 'paused';
  saveStore();
  return c.json({ session: s });
});

operate.post('/sessions/:id/resume', (c) => {
  loadStore();
  const s = SESSIONS.get(c.req.param('id'));
  if (!s) return c.json({ error: 'Session not found' }, 404);
  if (s.status !== 'paused') {
    return c.json({ error: `Cannot resume a session in status ${s.status}` }, 409);
  }
  s.status = 'running';
  saveStore();
  return c.json({ session: s });
});

operate.post('/sessions/:id/stop', async (c) => {
  loadStore();
  const s = SESSIONS.get(c.req.param('id'));
  if (!s) return c.json({ error: 'Session not found' }, 404);
  let body: StopOperateSessionBody = {};
  try {
    body = (await c.req.json<StopOperateSessionBody>()) ?? {};
  } catch {
    // Empty body is fine — defaults to soft stop.
  }
  s.status = 'stopped';
  s.stoppedAt = new Date().toISOString();
  s.flattenRequested = body.flatten === true;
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
  if (typeof body.maxOpenPositions === 'number' && body.maxOpenPositions > 0) {
    s.risk.maxOpenPositions = Math.floor(body.maxOpenPositions);
  }
  if (typeof body.maxDailyLossPct === 'number' && body.maxDailyLossPct > 0) {
    s.risk.maxDailyLossPct = body.maxDailyLossPct;
  }
  // maxRiskPctPerTrade is intentionally not mutable here — design §4.2.
  saveStore();
  return c.json({ session: s });
});

export default operate;
