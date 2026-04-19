/**
 * Full ArpaBox analysis pipeline — platform-agnostic.
 * Accepts pre-downloaded candles so any platform can call it.
 */
import type { Candle } from './strategy/types.js';
import type { StrategyParams } from './config.js';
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
export declare function createAnalysisResult(symbol: string): AnalysisResult;
export declare function analysisSummary(r: AnalysisResult): string;
export interface PineEngineResult {
    strategyState: Record<string, unknown>;
    pendingEntries: string[];
    trades: unknown[];
    equityCurve: number[];
}
export type PineEngineRunFn = (candles: Record<string, unknown>[]) => PineEngineResult;
/**
 * Run the full ArpaBox analysis pipeline on pre-fetched candles.
 *
 * @param runPine - Adapter function that runs PineEngine on candles
 */
export declare function analyzeCandles(symbol: string, candles: Candle[], runPine: PineEngineRunFn, _strategy?: StrategyParams, maPeriod?: number): AnalysisResult;
export declare function analyzeCandlesMulti(symbolsCandles: Record<string, Candle[]>, runPine: PineEngineRunFn, strategy?: StrategyParams, maPeriod?: number): AnalysisResult[];
//# sourceMappingURL=analysis.d.ts.map