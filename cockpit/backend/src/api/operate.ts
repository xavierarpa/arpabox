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

// In-memory store. Persistence to logs/operate/index.json arrives with the
// engine work; for now the store is process-lifetime so the user can see the
// session they just created in the active list.
const SESSIONS = new Map<string, OperateSessionSummary>();

operate.get('/sessions', (c) => {
  return c.json({ sessions: Array.from(SESSIONS.values()) });
});

operate.post('/sessions', async (c) => {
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
  return c.json({ session }, 201);
});

operate.post('/sessions/:id/stop', (c) => {
  const id = c.req.param('id');
  const s = SESSIONS.get(id);
  if (!s) return c.json({ error: 'Session not found' }, 404);
  s.status = 'stopped';
  s.stoppedAt = new Date().toISOString();
  return c.json({ session: s });
});

export default operate;
