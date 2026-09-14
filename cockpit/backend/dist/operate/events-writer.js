/**
 * Per-session events.jsonl writer.
 *
 * Mirrors the schema used by Tester / Backtest runs so the existing
 * TradeViewer / Report pages can consume Operate logs without any change.
 *
 * Path: `logs/<platform>/<env>/operate/<accountId>/<sessionId>/events.jsonl`
 *
 * Each line is one event. Categories: `lifecycle`, `tick-rate`, `signal`,
 * `order`, `position`, `state`, `error`, `metric`. We keep a single file per
 * session — Tester rotates by date, but a session is short-lived enough
 * that one file is simpler and identical to a single-day Tester run.
 */
import { mkdirSync, appendFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { getSettings } from '../config.js';
export class EventsWriter {
    path;
    constructor(platform, environment, accountId, sessionId) {
        this.path = resolve(getSettings().workspaceRoot, 'logs', platform, environment, 'operate', accountId, sessionId, 'events.jsonl');
    }
    getPath() {
        return this.path;
    }
    write(event) {
        mkdirSync(dirname(this.path), { recursive: true });
        appendFileSync(this.path, JSON.stringify(event) + '\n', 'utf-8');
    }
    async close() {
        // Writes are synchronous so a failed audit write prevents broker submission.
    }
}
