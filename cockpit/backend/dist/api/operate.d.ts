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
    timeframe?: Timeframe;
    risk: OperateSessionRisk;
}
export interface StopOperateSessionBody {
    flatten?: boolean;
}
declare const operate: Hono<import("hono/types").BlankEnv, import("hono/types").BlankSchema, "/">;
export default operate;
