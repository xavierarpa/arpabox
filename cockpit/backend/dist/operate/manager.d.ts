/**
 * LiveSessionManager — singleton that owns every active LiveSessionRunner.
 *
 * The route handlers in `api/operate.ts` delegate lifecycle to this manager
 * after persisting their session record; the manager is the only thing that
 * can construct a runner because it knows how to plug platform-specific
 * adapters (MT5 today, eToro stub) into the generic OrderRouter / QuoteSource
 * interfaces.
 */
import type { OperateSessionSummary } from '../api/operate.js';
import type { Timeframe } from './types.js';
export interface ManagerDeps {
    /** Look up a session by id (delegates to api/operate's SESSIONS map). */
    getSession: (id: string) => OperateSessionSummary | undefined;
    /** Persist the session map to disk. */
    persist: () => void;
}
export declare class LiveSessionManager {
    private readonly runners;
    private readonly starts;
    private deps;
    init(deps: ManagerDeps): void;
    /**
     * Construct adapters, run pre-flight, then start. Errors propagate so the
     * route handler can mark the session 'error' and return 502 cleanly.
     */
    startSession(session: OperateSessionSummary, timeframe: Timeframe): Promise<void>;
    private startRunner;
    pauseSession(sessionId: string): boolean;
    resumeSession(sessionId: string): Promise<boolean>;
    stopSession(sessionId: string, flatten: boolean): Promise<boolean>;
    hasRunner(sessionId: string): boolean;
    shutdownAll(): Promise<void>;
}
export declare function getOperateManager(): LiveSessionManager;
export declare function shutdownOperateManager(): Promise<void>;
