/**
 * Operate API — autonomous trading sessions.
 *
 * Operate is real-trading only. The session always places live orders against
 * the chosen account; whether those orders hit a demo or real broker is a
 * property of the account itself, not a per-session toggle. There is no paper
 * mode and no demo-vs-real selector here.
 *
 * This module currently keeps sessions in memory only; the engine, persistence
 * and order routing are wired in subsequent phases. See
 * docs/planning/OPERATE_PAGE_DESIGN.md for the full plan.
 */

import { Hono } from 'hono';
import { randomUUID } from 'node:crypto';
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

export interface OperateSessionSummary {
  id: string;
  accountId: string;
  status: OperateStatus;
  startedAt?: string;
  stoppedAt?: string;
  strategyFile: string;
  instruments: string[];
  risk: {
    maxRiskPctPerTrade: number;
    maxOpenPositions: number;
    maxDailyLossPct: number;
  };
  metrics: {
    realizedPnl: number;
    unrealizedPnl: number;
    ordersSent: number;
    signalsTaken: number;
  };
  lastError?: { code: string; message: string; at: string };
}

export interface CreateOperateSessionBody {
  accountId: string;
  strategyFile: string;
  instruments: string[];
  risk: {
    maxRiskPctPerTrade: number;
    maxOpenPositions: number;
    maxDailyLossPct: number;
  };
}

const operate = new Hono();

// In-memory store, hydrated from logs/operate/index.json on first access and
// flushed back to disk after every mutation. The format is a single JSON file
// with the shape `{ sessions: OperateSessionSummary[] }` per design §3.2.
// Persistence keeps sessions visible after a cockpit restart so the user can
// see the history (and reattach to active ones once the engine is wired).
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
    for (const s of data.sessions ?? []) {
      // Sessions left in transient states by a previous process are no longer
      // actually running — treat them as stopped on rehydrate so the user can
      // start a fresh one. The engine work will replace this with reattach.
      if (s.status === 'starting' || s.status === 'running' || s.status === 'paused' || s.status === 'stopping') {
        s.status = 'stopped';
        s.stoppedAt = s.stoppedAt ?? new Date().toISOString();
      }
      SESSIONS.set(s.id, s);
    }
  } catch (err) {
    // Corrupt file should not crash the cockpit; surface in console and start
    // empty. The user can delete the file manually if needed.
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

operate.get('/sessions', (c) => {
  loadStore();
  return c.json({ sessions: Array.from(SESSIONS.values()) });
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

  // Reject more than one active session per account (design §5.3).
  const existing = Array.from(SESSIONS.values()).find(
    (s) =>
      s.accountId === body.accountId &&
      (s.status === 'running' || s.status === 'starting' || s.status === 'paused'),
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
  };
  SESSIONS.set(session.id, session);
  saveStore();
  return c.json({ session }, 201);
});

operate.post('/sessions/:id/stop', (c) => {
  loadStore();
  const id = c.req.param('id');
  const s = SESSIONS.get(id);
  if (!s) return c.json({ error: 'Session not found' }, 404);
  s.status = 'stopped';
  s.stoppedAt = new Date().toISOString();
  saveStore();
  return c.json({ session: s });
});

export default operate;
