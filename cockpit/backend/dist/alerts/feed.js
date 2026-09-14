/** In-app feed — append-only JSONL log of dispatched events.
 *
 * Layout: logs/cockpit/alerts/<yyyy-mm-dd>.jsonl (one entry per line).
 * Read API merges the most recent N days lazily.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, appendFileSync, renameSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { getSettings } from '../config.js';
const RETENTION_DAYS = 30;
function feedDir() {
    return resolve(getSettings().workspaceRoot, 'logs', 'cockpit', 'alerts');
}
function fileForDate(date) {
    const yyyy = date.getUTCFullYear();
    const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(date.getUTCDate()).padStart(2, '0');
    return resolve(feedDir(), `${yyyy}-${mm}-${dd}.jsonl`);
}
function ensureDir() {
    const d = feedDir();
    if (!existsSync(d))
        mkdirSync(d, { recursive: true });
}
export function appendFeed(entry) {
    ensureDir();
    const path = fileForDate(new Date(entry.createdAt));
    appendFileSync(path, JSON.stringify(entry) + '\n', 'utf-8');
}
/** Append an updated snapshot, preserving read state changed during delivery. */
export function updateFeed(entry) {
    const content = readFileSync(fileForDate(new Date(entry.createdAt)), 'utf-8');
    for (const line of content.split('\n').filter(Boolean).reverse()) {
        let previous;
        try {
            previous = JSON.parse(line);
        }
        catch {
            continue;
        }
        if (previous.id === entry.id) {
            appendFeed({ ...entry, read: previous.read });
            return;
        }
    }
    throw new Error(`Alert ${entry.id} is missing from the persisted feed`);
}
export function listFeed(opts = {}) {
    ensureDir();
    const dir = feedDir();
    const files = readdirSync(dir)
        .filter(f => f.endsWith('.jsonl'))
        .sort()
        .reverse()
        .slice(0, RETENTION_DAYS);
    const limit = opts.limit === Infinity ? Infinity
        : Number.isFinite(opts.limit) ? Math.max(1, Math.floor(opts.limit)) : 200;
    const search = opts.search?.toLowerCase();
    const out = [];
    const seen = new Set();
    for (const file of files) {
        if (out.length >= limit)
            break;
        const path = resolve(dir, file);
        let content;
        content = readFileSync(path, 'utf-8');
        const lines = content.split('\n').filter(Boolean).reverse();
        for (const line of lines) {
            if (out.length >= limit)
                break;
            try {
                const entry = JSON.parse(line);
                if (!entry || typeof entry.id !== 'string' || typeof entry.title !== 'string'
                    || typeof entry.message !== 'string' || !Array.isArray(entry.deliveries))
                    continue;
                if (seen.has(entry.id))
                    continue;
                seen.add(entry.id);
                if (opts.severity && entry.severity !== opts.severity)
                    continue;
                if (opts.category && entry.category !== opts.category)
                    continue;
                if (search) {
                    const hay = `${entry.title} ${entry.message}`.toLowerCase();
                    if (!hay.includes(search))
                        continue;
                }
                out.push(entry);
            }
            catch {
                // Skip malformed lines.
            }
        }
    }
    return out;
}
export function unreadCount() {
    return listFeed({ limit: Infinity }).filter(e => !e.read).length;
}
/** Mark all stored snapshots as read; count each logical event once. */
export function markAllRead() {
    ensureDir();
    const dir = feedDir();
    const files = readdirSync(dir).filter(f => f.endsWith('.jsonl'));
    const updatedIds = new Set();
    for (const file of files) {
        const path = resolve(dir, file);
        let content;
        content = readFileSync(path, 'utf-8');
        const lines = content.split('\n').filter(Boolean);
        let touched = false;
        const next = lines.map(line => {
            try {
                const entry = JSON.parse(line);
                if (!entry.read) {
                    entry.read = true;
                    updatedIds.add(entry.id);
                    touched = true;
                }
                return JSON.stringify(entry);
            }
            catch {
                return line;
            }
        });
        if (touched) {
            const pending = `${path}.pending`;
            try {
                writeFileSync(pending, next.join('\n') + '\n', 'utf-8');
                renameSync(pending, path);
            }
            finally {
                rmSync(pending, { force: true });
            }
        }
    }
    return updatedIds.size;
}
