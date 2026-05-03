/** In-app feed — append-only JSONL log of dispatched events.
 *
 * Layout: logs/cockpit/alerts/<yyyy-mm-dd>.jsonl (one entry per line).
 * Read API merges the most recent N days lazily.
 */
import type { FeedEntry, Severity } from './types.js';
export declare function appendFeed(entry: FeedEntry): void;
interface ListOptions {
    limit?: number;
    severity?: Severity;
    category?: string;
    search?: string;
}
export declare function listFeed(opts?: ListOptions): FeedEntry[];
export declare function unreadCount(): number;
/** Mark all entries up to (and including) the given timestamp as read. */
export declare function markAllRead(): number;
export {};
