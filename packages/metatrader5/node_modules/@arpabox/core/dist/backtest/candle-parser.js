/** Shared candle parsing and persistence utilities. */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
/**
 * Convert raw API dicts into Candle objects.
 * Handles multiple key conventions (lowercase, capitalised, eToro-style).
 */
export function parseCandles(raw) {
    return raw.map(r => ({
        timestamp: String(r['timestamp'] ?? r['fromDate'] ?? ''),
        open: Number(r['open'] ?? r['Open'] ?? 0),
        high: Number(r['high'] ?? r['High'] ?? 0),
        low: Number(r['low'] ?? r['Low'] ?? 0),
        close: Number(r['close'] ?? r['Close'] ?? 0),
        volume: Number(r['volume'] ?? 0),
    }));
}
export function saveCandles(candlesRaw, path) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify(candlesRaw));
}
export function loadCandles(path) {
    return JSON.parse(readFileSync(path, 'utf-8'));
}
//# sourceMappingURL=candle-parser.js.map