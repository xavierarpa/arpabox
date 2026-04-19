/**
 * Shared backtest runner — platform-agnostic orchestration.
 * Platforms call `runBacktestPipeline()` after fetching candles.
 */
import type { Candle } from '../strategy/types.js';
import type { StrategyParams, BacktestParams } from '../config.js';
import type { BacktestResult } from './types.js';
/**
 * Run a strategy on candles and return a BacktestResult.
 *
 * NOTE: This is a placeholder for the PineEngine integration.
 * The actual PineEngine will be loaded from `@arpabox/tools` once migrated.
 * For now callers should provide their own `runStrategy` callback.
 */
export type RunStrategyFn = (candles: Candle[], capital: number, pointValue: number, riskPct: number) => BacktestResult;
export interface BacktestPipelineOptions {
    instrumentsCandles: Record<string, Candle[]>;
    instrumentsConfig: Record<string, Record<string, unknown>>;
    strategy: StrategyParams;
    backtest: BacktestParams;
    runDir: string;
    period: string;
    count: number;
    runStrategy: RunStrategyFn;
}
/**
 * Run backtest engine on pre-fetched candles, generate reports.
 * Returns the path to the consolidated summary.json.
 */
export declare function runBacktestPipeline(opts: BacktestPipelineOptions): string | null;
//# sourceMappingURL=runner.d.ts.map