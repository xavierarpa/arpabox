/**
 * Session filter — only allow signals during London / New York sessions.
 *
 * Modes:
 * - strict:   London (09-10 UTC) and NY (15:30-16:30 UTC)
 * - extended: London (07-11 UTC) and NY (13:30-18:00 UTC)
 * - always:   no filter, trades 24/7
 */
export type SessionMode = 'strict' | 'extended' | 'always';
/**
 * Return true if `dt` falls inside an active trading session.
 *
 * The date is interpreted as UTC. For timezone conversion the caller
 * should convert before passing (browser: `toLocaleString` / node: `Intl`).
 */
export declare function inTradingSession(dt: Date, sessionMode?: SessionMode): boolean;
//# sourceMappingURL=session-filter.d.ts.map