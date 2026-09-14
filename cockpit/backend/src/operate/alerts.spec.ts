import { describe, expect, it, vi } from 'vitest';
import { emitOperateAlert } from './alerts.js';
import { emitAlert } from '../alerts/bus.js';
import type { OperateSessionSummary } from '../api/operate.js';

vi.mock('../alerts/bus.js', () => ({ emitAlert: vi.fn(async () => {}) }));

describe('Operate alert delivery', () => {
  it('records correlation ids and catches notification delivery failures', async () => {
    const error = new Error('notification feed unavailable');
    vi.mocked(emitAlert).mockRejectedValueOnce(error);
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    emitOperateAlert({ id: 'session', accountId: 'account' } as OperateSessionSummary,
      'operate.failed', 'Operate failed', 'Broker unavailable');
    await Promise.resolve();
    expect(emitAlert).toHaveBeenCalledWith(expect.objectContaining({
      payload: { sessionId: 'session', accountId: 'account', platform: undefined, environment: undefined },
      eventUid: 'operate.failed:session:Broker unavailable',
    }));
    expect(log).toHaveBeenCalledWith('[operate] Alert delivery failed:', error);
    log.mockRestore();
  });
});
