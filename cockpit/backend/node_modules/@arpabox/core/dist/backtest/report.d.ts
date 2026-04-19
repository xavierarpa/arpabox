/** Generate backtest summary as JSON + JSONL. */
import type { BacktestResult } from './types.js';
export declare function generateReport(result: BacktestResult, outputDir: string, mcIterations?: number): string;
export declare function generateConsolidatedReport(runDir: string, period: string, count: number): string;
//# sourceMappingURL=report.d.ts.map