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
import type { Timeframe } from '../operate/types.js';
export type OperateStatus = 'idle' | 'starting' | 'running' | 'paused' | 'stopping' | 'stopped' | 'error';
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
    lastError?: {
        code: string;
        message: string;
        at: string;
    };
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
    brokerIdentity?: {
        login: number;
        server: string;
    };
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
declare const operate: Hono<import("hono/types").BlankEnv, import("hono/types").BlankSchema, "/">;
export declare function listOperateSessions(): OperateSessionSummary[];
export default operate;
