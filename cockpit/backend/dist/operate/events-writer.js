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
import { mkdirSync, existsSync, createWriteStream } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { getSettings } from '../config.js';
export class EventsWriter {
    path;
    stream = null;
    constructor(platform, environment, accountId, sessionId) {
        this.path = resolve(getSettings().workspaceRoot, 'logs', platform, environment, 'operate', accountId, sessionId, 'events.jsonl');
    }
    getPath() {
        return this.path;
    }
    write(event) {
        if (!this.stream) {
            const dir = dirname(this.path);
            if (!existsSync(dir))
                mkdirSync(dir, { recursive: true });
            this.stream = createWriteStream(this.path, { flags: 'a' });
            this.stream.on('error', (err) => {
                console.error(`[operate] events writer error (${this.path}):`, err);
            });
        }
        try {
            this.stream.write(JSON.stringify(event) + '\n');
        }
        catch (err) {
            console.error('[operate] events.jsonl write failed:', err);
        }
    }
    async close() {
        if (!this.stream)
            return;
        await new Promise((res) => {
            this.stream.end(() => res());
        });
        this.stream = null;
    }
}
