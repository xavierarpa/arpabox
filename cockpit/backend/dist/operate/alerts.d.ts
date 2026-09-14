import type { OperateSessionSummary } from '../api/operate.js';
/** Notifications are best-effort; the session audit/persistence path is not. */
export declare function emitOperateAlert(session: OperateSessionSummary, eventDefId: string, title: string, message: string, details?: Record<string, unknown>): void;
