/**
 * Backtester — run ArpaBox strategy on historical data and generate reports.
 */
import { type BacktestResult, type Metrics, type MonteCarloResult, type PineEngineRunFn } from '@arpabox/core';
import { type ToolsConfig } from './config.js';
export interface BacktestOutput {
    result: BacktestResult;
    metrics: Metrics;
    monteCarlo: MonteCarloResult;
    reportDir: string | null;
}
export declare function runBacktest(symbol: string, runPine: PineEngineRunFn, opts?: {
    period?: string;
    count?: number;
    rangePeriod?: string;
    start?: string;
    end?: string;
    initialCapital?: number;
    cfg?: ToolsConfig;
    outputDir?: string;
}): Promise<BacktestOutput>;
export declare function backtestComparison(symbols: string[], runPine: PineEngineRunFn, opts?: {
    period?: string;
    count?: number;
    rangePeriod?: string;
    start?: string;
    end?: string;
    initialCapital?: number;
    cfg?: ToolsConfig;
    runPineForSymbol?: (symbol: string) => PineEngineRunFn;
}): Promise<string>;
//# sourceMappingURL=backtester.d.ts.map