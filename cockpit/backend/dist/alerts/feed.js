/** In-app feed — append-only JSONL log of dispatched events.
 *
 * Layout: logs/cockpit/alerts/<yyyy-mm-dd>.jsonl (one entry per line).
 * Read API merges the most recent N days lazily.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, appendFileSync } from 'node:fs';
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
    const path = fileForDate(new Date());
    appendFileSync(path, JSON.stringify(entry) + '\n', 'utf-8');
}
export function listFeed(opts = {}) {
    ensureDir();
    const dir = feedDir();
    const files = readdirSync(dir)
        .filter(f => f.endsWith('.jsonl'))
        .sort()
        .reverse()
        .slice(0, RETENTION_DAYS);
    const limit = opts.limit ?? 200;
    const search = opts.search?.toLowerCase();
    const out = [];
    for (const file of files) {
        if (out.length >= limit)
            break;
        const path = resolve(dir, file);
        let content;
        try {
            content = readFileSync(path, 'utf-8');
        }
        catch {
            continue;
        }
        const lines = content.split('\n').filter(Boolean).reverse();
        for (const line of lines) {
            if (out.length >= limit)
                break;
            try {
                const entry = JSON.parse(line);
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
    return listFeed({ limit: 500 }).filter(e => !e.read).length;
}
/** Mark all entries up to (and including) the given timestamp as read. */
export function markAllRead() {
    ensureDir();
    const dir = feedDir();
    const files = readdirSync(dir).filter(f => f.endsWith('.jsonl'));
    let updated = 0;
    for (const file of files) {
        const path = resolve(dir, file);
        let content;
        try {
            content = readFileSync(path, 'utf-8');
        }
        catch {
            continue;
        }
        const lines = content.split('\n').filter(Boolean);
        let touched = false;
        const next = lines.map(line => {
            try {
                const entry = JSON.parse(line);
                if (!entry.read) {
                    entry.read = true;
                    updated += 1;
                    touched = true;
                }
                return JSON.stringify(entry);
            }
            catch {
                return line;
            }
        });
        if (touched)
            writeFileSync(path, next.join('\n') + '\n', 'utf-8');
    }
    return updated;
}
