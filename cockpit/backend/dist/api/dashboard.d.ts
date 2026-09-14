/** Operational dashboard, plus the legacy backtest summary API. */
import { Hono } from 'hono';
import { type OperateSessionSummary } from './operate.js';
import { type Channel, type FeedEntry } from '../alerts/index.js';
declare const dashboard: Hono<import("hono/types").BlankEnv, import("hono/types").BlankSchema, "/">;
interface DashboardAccount {
    id: string;
    label: string;
    platform: string;
    environment: string;
    enabled: boolean;
    externalEaActive: boolean;
}
export declare function buildOperationsDashboard(accounts: DashboardAccount[], sessions: OperateSessionSummary[], channels: Channel[], feed: FeedEntry[], unread: number, now?: number): {
    generatedAt: string;
    counts: {
        accounts: number;
        enabledAccounts: number;
        activeSessions: number;
        runningSessions: number;
        pausedSessions: number;
        attentionSessions: number;
        interruptedSessions: number;
        unreadAlerts: number;
    };
    accounts: {
        activeSessions: number;
        id: string;
        label: string;
        platform: string;
        environment: string;
        enabled: boolean;
        externalEaActive: boolean;
    }[];
    sessions: {
        id: string;
        accountId: string;
        accountLabel: string;
        platform: string;
        environment: string;
        status: import("./operate.js").OperateStatus;
        active: boolean;
        interrupted: boolean;
        strategyFile: string;
        instruments: string[];
        timeframe: import("../operate/types.js").Timeframe;
        startedAt: string | undefined;
        stoppedAt: string | undefined;
        lastTickAt: number | undefined;
        quoteState: string;
        issues: string[];
    }[];
    platforms: {
        id: string;
        name: string;
        execution: string;
        detail: string;
    }[];
    alerts: {
        externalChannels: number;
        enabledChannels: number;
        failingChannels: {
            id: string;
            name: string;
            enabled: boolean;
            lastError: string | undefined;
        }[];
        recent: {
            id: string;
            title: string;
            message: string;
            severity: import("../alerts/types.js").Severity;
            createdAt: string;
            read: boolean;
            eventDefId: string;
        }[];
    };
};
export default dashboard;
