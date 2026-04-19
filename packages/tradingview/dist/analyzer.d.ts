/**
 * Analyze one or multiple symbols using ArpaBox core engines.
 */
import { type AnalysisResult, type PineEngineRunFn } from '@arpabox/core';
import { type ToolsConfig } from './config.js';
export type { AnalysisResult };
export declare function analyze(symbol: string, runPine: PineEngineRunFn, period?: string, cfg?: ToolsConfig): Promise<AnalysisResult>;
export declare function analyzeMulti(symbols: string[], runPine: PineEngineRunFn, period?: string, cfg?: ToolsConfig): Promise<AnalysisResult[]>;
//# sourceMappingURL=analyzer.d.ts.map