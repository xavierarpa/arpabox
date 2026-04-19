/**
 * Scanner — screen multiple symbols for active signals and trends.
 */
import { type AnalysisResult, type PineEngineRunFn } from '@arpabox/core';
import { type ToolsConfig } from './config.js';
export interface ScanOptions {
    symbols?: string[];
    period?: string;
    cfg?: ToolsConfig;
    runPine: PineEngineRunFn;
    onlySignals?: boolean;
    onlyTrend?: 'BULLISH' | 'BEARISH';
}
export declare function scan(opts: ScanOptions): Promise<AnalysisResult[]>;
export declare function scanReport(results: AnalysisResult[]): string;
//# sourceMappingURL=scanner.d.ts.map