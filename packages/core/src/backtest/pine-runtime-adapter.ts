import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Candle } from '../strategy/types.js';
import type { Trade } from './types.js';

interface PineRuntimeTradeRecord {
  direction?: unknown;
  entryPrice?: unknown;
  exitPrice?: unknown;
  entryTime?: unknown;
  exitTime?: unknown;
  exitReason?: unknown;
  slPrice?: unknown;
  originalSl?: unknown;
  pnl?: unknown;
  qty?: unknown;
  commission?: unknown;
  point_value?: unknown;
  risk_amount?: unknown;
}

function asFiniteNumber(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function normalizeDirection(value: unknown): 'LONG' | 'SHORT' {
  if (value === 1 || value === '1') return 'LONG';
  if (value === -1 || value === '-1') return 'SHORT';
  const s = String(value ?? '').toUpperCase();
  return s === 'SHORT' ? 'SHORT' : 'LONG';
}

function normalizeTime(value: unknown): string {
  if (typeof value === 'string') return value;
  const n = asFiniteNumber(value);
  if (n == null) return '';
  const millis = n > 1_000_000_000_000 ? n : n * 1000;
  return new Date(millis).toISOString();
}

export function normalizePineRuntimeTrades(runtimeTrades: unknown[] | undefined): Trade[] {
  const rows = Array.isArray(runtimeTrades) ? runtimeTrades : [];
  return rows.map((raw) => {
    const t = (raw ?? {}) as PineRuntimeTradeRecord;
    const entryTime = normalizeTime(t.entryTime);
    const exitTime = normalizeTime(t.exitTime);
    const entryPrice = asFiniteNumber(t.entryPrice) ?? 0;
    const exitPrice = asFiniteNumber(t.exitPrice);
    const originalSl = asFiniteNumber(t.originalSl);
    const finalSl = asFiniteNumber(t.slPrice);
    const sl: Trade['sl'] = [];

    if (originalSl != null && originalSl !== 0) {
      sl.push({ t: entryTime, p: originalSl });
    }
    if (finalSl != null && finalSl !== 0 && finalSl !== originalSl) {
      sl.push({ t: exitTime || entryTime, p: finalSl });
    }

    return {
      direction: normalizeDirection(t.direction),
      entryPrice,
      exitPrice,
      entryTime,
      exitTime,
      exitReason: typeof t.exitReason === 'string' ? t.exitReason : '',
      sl,
      tp: [],
      ...(typeof t.pnl === 'number' && Number.isFinite(t.pnl) ? { pnl: t.pnl } : {}),
      ...(typeof t.qty === 'number' && Number.isFinite(t.qty) ? { qty: t.qty } : {}),
      ...(typeof t.commission === 'number' && Number.isFinite(t.commission) ? { commission: t.commission } : {}),
      ...(typeof t.point_value === 'number' && Number.isFinite(t.point_value) ? { point_value: t.point_value } : {}),
      ...(typeof t.risk_amount === 'number' && Number.isFinite(t.risk_amount) ? { risk_amount: t.risk_amount } : {}),
    };
  });
}

export function saveBacktestCandles(candles: Candle[], symbolDir: string): void {
  mkdirSync(symbolDir, { recursive: true });
  const rows = candles.map(c => ({
    t: c.timestamp,
    o: c.open,
    h: c.high,
    l: c.low,
    c: c.close,
    v: c.volume,
  }));
  writeFileSync(join(symbolDir, 'candles.json'), JSON.stringify(rows));
}