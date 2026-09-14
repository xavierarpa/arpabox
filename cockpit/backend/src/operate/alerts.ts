import { emitAlert } from '../alerts/bus.js';
import type { OperateSessionSummary } from '../api/operate.js';

/** Notifications are best-effort; the session audit/persistence path is not. */
export function emitOperateAlert(
  session: OperateSessionSummary,
  eventDefId: string,
  title: string,
  message: string,
  details: Record<string, unknown> = {},
): void {
  void emitAlert({
    eventDefId, title, message,
    payload: { sessionId: session.id, accountId: session.accountId,
      platform: session.platform, environment: session.environment, ...details },
    eventUid: `${eventDefId}:${session.id}:${details.brokerOrderId ?? message}`,
  }).catch(err => console.error('[operate] Alert delivery failed:', err));
}
