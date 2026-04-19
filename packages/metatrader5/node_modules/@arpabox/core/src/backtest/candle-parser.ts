/** Shared candle parsing and persistence utilities. */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Candle } from '../strategy/types.js';

/**
 * Convert raw API dicts into Candle objects.
 * Handles multiple key conventions (lowercase, capitalised, eToro-style).
 */
export function parseCandles(raw: Record<string, unknown>[]): Candle[] {
  return raw.map(r => ({
    timestamp: String(r['timestamp'] ?? r['fromDate'] ?? ''),
    open: Number(r['open'] ?? r['Open'] ?? 0),
    high: Number(r['high'] ?? r['High'] ?? 0),
    low: Number(r['low'] ?? r['Low'] ?? 0),
    close: Number(r['close'] ?? r['Close'] ?? 0),
    volume: Number(r['volume'] ?? 0),
  }));
}

export function saveCandles(candlesRaw: Record<string, unknown>[], path: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(candlesRaw));
}

export function loadCandles(path: string): Record<string, unknown>[] {
  return JSON.parse(readFileSync(path, 'utf-8'));
}
