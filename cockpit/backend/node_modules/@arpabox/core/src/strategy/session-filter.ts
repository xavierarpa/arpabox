/**
 * Session filter — only allow signals during London / New York sessions.
 *
 * Modes:
 * - strict:   London (09-10 UTC) and NY (15:30-16:30 UTC)
 * - extended: London (07-11 UTC) and NY (13:30-18:00 UTC)
 * - always:   no filter, trades 24/7
 */

export type SessionMode = 'strict' | 'extended' | 'always';

interface TimeWindow {
  startHour: number;
  startMinute: number;
  endHour: number;
  endMinute: number;
}

const STRICT_LONDON: TimeWindow = { startHour: 9, startMinute: 0, endHour: 10, endMinute: 0 };
const STRICT_NY: TimeWindow = { startHour: 15, startMinute: 30, endHour: 16, endMinute: 30 };

const EXTENDED_LONDON: TimeWindow = { startHour: 7, startMinute: 0, endHour: 11, endMinute: 0 };
const EXTENDED_NY: TimeWindow = { startHour: 13, startMinute: 30, endHour: 18, endMinute: 0 };

function inWindow(hour: number, minute: number, w: TimeWindow): boolean {
  const t = hour * 60 + minute;
  const start = w.startHour * 60 + w.startMinute;
  const end = w.endHour * 60 + w.endMinute;
  return t >= start && t < end;
}

/**
 * Return true if `dt` falls inside an active trading session.
 *
 * The date is interpreted as UTC. For timezone conversion the caller
 * should convert before passing (browser: `toLocaleString` / node: `Intl`).
 */
export function inTradingSession(
  dt: Date,
  sessionMode: SessionMode = 'strict',
): boolean {
  if (sessionMode === 'always') return true;

  const hour = dt.getUTCHours();
  const minute = dt.getUTCMinutes();

  const london = sessionMode === 'extended' ? EXTENDED_LONDON : STRICT_LONDON;
  const ny = sessionMode === 'extended' ? EXTENDED_NY : STRICT_NY;

  return inWindow(hour, minute, london) || inWindow(hour, minute, ny);
}
