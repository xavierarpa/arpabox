/**
 * Full ArpaBox analysis pipeline — platform-agnostic.
 * Accepts pre-downloaded candles so any platform can call it.
 */

import type { Candle } from './strategy/types.js';
import type { StrategyParams } from './config.js';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface BoxSnapshot {
  top: number;
  bottom: number;
  height: number;
  phase: string;
  direction: string;
  midpoint: number;
}

export interface SignalSnapshot {
  type: string;
  direction: string;
  entryPrice: number;
  slPrice: number;
  riskReward: number;
}

export interface AnalysisResult {
  symbol: string;
  lastPrice: number;
  ma500Value: number;
  trend: string;
  activeBox: BoxSnapshot | null;
  signal: SignalSnapshot | null;
  invalidation: string | null;
  numCandles: number;
  error: string | null;
}

export function createAnalysisResult(symbol: string): AnalysisResult {
  return {
    symbol,
    lastPrice: 0,
    ma500Value: 0,
    trend: 'UNDEFINED',
    activeBox: null,
    signal: null,
    invalidation: null,
    numCandles: 0,
    error: null,
  };
}

export function analysisSummary(r: AnalysisResult): string {
  const sig = r.signal
    ? `  → ${r.signal.type} ${r.signal.direction} @ ${r.signal.entryPrice.toFixed(2)}`
    : '';
  const inv = r.invalidation ? `  [INVALIDATED: ${r.invalidation}]` : '';
  const box = r.activeBox
    ? `  Box [${r.activeBox.bottom.toFixed(2)} – ${r.activeBox.top.toFixed(2)}] ${r.activeBox.phase}`
    : '  No box';
  return `${r.symbol} | ${r.trend} | MA500=${r.ma500Value.toFixed(2)} | Last=${r.lastPrice.toFixed(2)}${box}${sig}${inv}`;
}

// ---------------------------------------------------------------------------
// Analysis — requires a PineEngine adapter
// ---------------------------------------------------------------------------

export interface PineEngineResult {
  strategyState: Record<string, unknown>;
  pendingEntries: string[];
  trades: unknown[];
  equityCurve: number[];
}

export type PineEngineRunFn = (candles: Record<string, unknown>[]) => PineEngineResult;

function unwrap(val: unknown): unknown {
  if (Array.isArray(val)) return val.length ? val[val.length - 1] : null;
  if (val && typeof val === 'object' && 'current' in val) return (val as { current: unknown }).current;
  return val;
}

/**
 * Run the full ArpaBox analysis pipeline on pre-fetched candles.
 *
 * @param runPine - Adapter function that runs PineEngine on candles
 */
export function analyzeCandles(
  symbol: string,
  candles: Candle[],
  runPine: PineEngineRunFn,
  _strategy?: StrategyParams,
  maPeriod: number = 500,
): AnalysisResult {
  const result = createAnalysisResult(symbol);

  if (candles.length < maPeriod + 20) {
    result.error = `Not enough data: ${candles.length} candles (need ${maPeriod + 20}+)`;
    return result;
  }

  result.numCandles = candles.length;
  result.lastPrice = candles[candles.length - 1].close;

  const candleDicts = candles.map(c => ({
    o: c.open, h: c.high, l: c.low, c: c.close, v: c.volume, t: c.timestamp,
  }));

  const pineResult = runPine(candleDicts);
  const st = pineResult.strategyState;

  // MA500
  result.ma500Value = Number(unwrap(st['ma500']) ?? 0);

  // Trend
  const maBullish = st['maBullish'];
  const maBearish = st['maBearish'];
  if (maBullish && !maBearish) result.trend = 'BULLISH';
  else if (maBearish && !maBullish) result.trend = 'BEARISH';
  else result.trend = 'UNDEFINED';

  // Active box
  const bxPhase = Number(st['bx_phase'] ?? 0);
  const bxTop = unwrap(st['bx_top']) as number | null;
  const bxBottom = unwrap(st['bx_bottom']) as number | null;
  const bxDir = Number(st['bx_dir'] ?? 0);

  if (bxPhase > 0 && bxTop && bxBottom) {
    const phaseMap: Record<number, string> = { 1: 'BUILDING', 2: 'CONFIRMED' };
    const dirMap: Record<number, string> = { 1: 'UP_BOX', '-1': 'DOWN_BOX' };
    result.activeBox = {
      top: bxTop,
      bottom: bxBottom,
      height: bxTop - bxBottom,
      phase: phaseMap[bxPhase] ?? 'UNKNOWN',
      direction: dirMap[bxDir] ?? 'UNKNOWN',
      midpoint: (bxTop + bxBottom) / 2,
    };
  }

  // Pending signals
  const pending = pineResult.pendingEntries;
  if (pending.length && bxPhase === 2) {
    const sigDir = Number(st['sig_dir'] ?? 0);
    const sigEntry = unwrap(st['sig_entry']) as number | null;
    const sigSl = unwrap(st['sig_sl']) as number | null;
    const sigPendingA = st['sig_pendingA'];

    if (sigEntry && sigSl && sigDir !== 0) {
      const sigType = sigPendingA || pending.some(eid => eid.includes('SigA'))
        ? 'SIGNAL_A' : 'SIGNAL_B';
      const sigDirection = sigDir === 1 ? 'BULLISH' : 'BEARISH';

      let rr = 0;
      if (result.activeBox && sigEntry !== sigSl) {
        const targetDist = result.activeBox.height;
        const riskDist = Math.abs(sigEntry - sigSl);
        rr = riskDist > 0 ? targetDist / riskDist : 0;
      }

      result.signal = {
        type: sigType,
        direction: sigDirection,
        entryPrice: sigEntry,
        slPrice: sigSl,
        riskReward: Math.round(rr * 100) / 100,
      };
    }
  }

  // Invalidation
  if (result.activeBox && result.activeBox.phase === 'CONFIRMED' && !pending.length) {
    result.invalidation = 'Pine strategy: conditions not met for signal';
  }

  return result;
}

export function analyzeCandlesMulti(
  symbolsCandles: Record<string, Candle[]>,
  runPine: PineEngineRunFn,
  strategy?: StrategyParams,
  maPeriod: number = 500,
): AnalysisResult[] {
  return Object.entries(symbolsCandles).map(
    ([sym, candles]) => analyzeCandles(sym, candles, runPine, strategy, maPeriod),
  );
}
