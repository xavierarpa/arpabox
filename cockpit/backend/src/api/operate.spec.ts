import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import type { OperateSessionSummary } from './operate.js';
import { emitAlert } from '../alerts/bus.js';

const mocks = vi.hoisted(() => ({
  files: new Map<string, string>(), start: vi.fn(), pause: vi.fn(), resume: vi.fn(), stop: vi.fn(),
  init: vi.fn(), write: vi.fn(), exists: vi.fn(),
}));
vi.mock('node:fs', async importOriginal => {
  const original = await importOriginal<typeof import('node:fs')>();
  return { ...original,
    existsSync: (path: string) => mocks.files.has(path),
    readFileSync: (path: string) => {
      const value = mocks.files.get(path); if (value == null) throw new Error('missing file'); return value;
    },
    mkdirSync: vi.fn(),
    writeFileSync: (path: string, value: string) => { mocks.write(); mocks.files.set(path, value); },
    renameSync: (from: string, to: string) => { mocks.files.set(to, mocks.files.get(from)!); mocks.files.delete(from); },
  };
});
vi.mock('../config.js', () => ({ getSettings: () => ({ workspaceRoot: 'C:\\operate-test' }) }));
vi.mock('../alerts/bus.js', () => ({ emitAlert: vi.fn(async () => {}) }));
vi.mock('../operate/manager.js', () => ({ getOperateManager: () => ({
  init: mocks.init, startSession: mocks.start, pauseSession: mocks.pause,
  resumeSession: mocks.resume, stopSession: mocks.stop,
}) }));
vi.mock('../operate/strategy-loader.js', () => ({ preflightAutonomousStrategy: () => ({ ok: true, entries: [] }) }));
vi.mock('../operate/account-loader.js', () => ({ loadAccount: () => ({ platform: 'mt5', environment: 'demo' }) }));
beforeEach(() => {
  vi.resetModules(); vi.resetAllMocks(); mocks.files.clear();
  mocks.start.mockImplementation(async (session: OperateSessionSummary) => { session.status = 'running'; });
  mocks.stop.mockResolvedValue(true);
});
async function app(): Promise<Hono> {
  return new Hono().route('/operate', (await import('./operate.js')).default);
}
const body = { accountId: 'account', strategyFile: 'strategy.pine', instruments: ['EURUSD'],
  risk: { maxRiskPctPerTrade: 1, maxOpenPositions: 3, maxDailyLossPct: 3 } };
async function create(application: Hono, changes = {}) {
  return application.request('/operate/sessions', { method: 'POST',
    headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, ...changes }) });
}
const storePath = 'C:\\operate-test\\logs\\operate\\index.json';
function stored(status: OperateSessionSummary['status'] = 'running'): OperateSessionSummary {
  return { ...body, id: 'existing', startedAt: '2026-09-14T09:00:00Z', status,
    metrics: { ordersSent: 0, signalsTaken: 0, realizedPnl: 0, unrealizedPnl: 0 } };
}
describe('Operate API safety', () => {
  it.each([
    { timeframe: 'M2' }, { instruments: ['X', 'X'] }, { instruments: [null] },
    { instruments: [''] }, { strategyFile: '..\\strategy.pine' }, { accountId: 42 },
    { risk: { ...body.risk, maxRiskPctPerTrade: 1.1 } },
    { risk: { ...body.risk, maxOpenPositions: 0.5 } },
    { risk: { ...body.risk, maxDailyLossPct: -1 } },
    { risk: { ...body.risk, maxRiskPctPerTrade: null } }, { risk: 'unsafe' }, { risk: null },
  ])('rejects malformed or unsafe starts before constructing a runner: %j', async changes => {
    const result = await create(await app(), changes);
    expect(result.status).toBe(400); expect(mocks.start).not.toHaveBeenCalled();
  });
  it('marks even early manager validation failures as errors', async () => {
    mocks.start.mockRejectedValue(new Error('account disabled'));
    const application = await app();
    const result = await create(application);
    expect(result.status).toBe(502);
    const data = await result.json() as { session: OperateSessionSummary };
    expect(data.session.status).toBe('error');
    const all = await application.request('/operate/sessions');
    expect((await all.json() as { sessions: OperateSessionSummary[] }).sessions[0].status).toBe('error');
  });
  it('never reports failed flatten as stopped or successful', async () => {
    mocks.stop.mockRejectedValue(new Error('broker position remains'));
    const application = await app();
    const created = await create(application);
    const { session } = await created.json() as { session: OperateSessionSummary };
    const result = await application.request(`/operate/sessions/${session.id}/stop`,
      { method: 'POST', body: JSON.stringify({ flatten: true }) });
    expect(result.status).toBe(502);
    const data = await result.json() as { session: OperateSessionSummary };
    expect(data.session.status).toBe('error');
    expect(data.session.reconciliationRequired).toBe(true);
    expect((await create(application)).status).toBe(409);
  });
  it('does not fabricate paused or running state without an actual runner', async () => {
    mocks.pause.mockReturnValue(false);
    const application = await app();
    const { session } = await (await create(application)).json() as { session: OperateSessionSummary };
    expect((await application.request(`/operate/sessions/${session.id}/pause`, { method: 'POST' })).status).toBe(409);
    expect((await (await application.request('/operate/sessions')).json() as { sessions: OperateSessionSummary[] })
      .sessions[0].status).toBe('running');
  });
  it('persists restart rescue and blocks a new session until exposure is reconciled', async () => {
    mocks.files.set(storePath, JSON.stringify({ sessions: [stored()] }));
    const application = await app();
    const result = await application.request('/operate/sessions');
    const data = await result.json() as { sessions: OperateSessionSummary[] };
    expect(data.sessions[0]).toMatchObject({ status: 'error', reconciliationRequired: true,
      lastError: { code: 'cockpit-restart' } });
    expect(JSON.parse(mocks.files.get(storePath)!).sessions[0].status).toBe('error');
    expect(emitAlert).toHaveBeenCalledWith(expect.objectContaining({ eventDefId: 'operate.interrupted' }));
    expect((await create(application)).status).toBe(409);
  });
  it('does not overwrite a corrupt store with an empty store', async () => {
    mocks.files.set(storePath, '{broken');
    const result = await create(await app());
    expect(result.status).toBe(500);
    expect(mocks.start).not.toHaveBeenCalled();
    expect(mocks.files.get(storePath)).toBe('{broken');
  });
  it('refuses broker startup if persistence fails', async () => {
    mocks.write.mockImplementation(() => { throw new Error('disk full'); });
    expect((await create(await app())).status).toBe(500);
    expect(mocks.start).not.toHaveBeenCalled();
  });
  it('validates the whole risk patch without partial mutations', async () => {
    const application = await app();
    const { session } = await (await create(application)).json() as { session: OperateSessionSummary };
    const result = await application.request(`/operate/sessions/${session.id}/risk`, { method: 'PATCH',
      body: JSON.stringify({ maxOpenPositions: 5, maxDailyLossPct: -1 }) });
    expect(result.status).toBe(400);
    const sessions = await (await application.request('/operate/sessions')).json() as { sessions: OperateSessionSummary[] };
    expect(sessions.sessions[0].risk).toEqual(body.risk);
  });
});
