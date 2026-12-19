/**
 * Analyze one or multiple symbols using ArpaBox core engines.
 */

import {
  analyzeCandles,
  type AnalysisResult,
  type PineEngineRunFn,
} from '@arpabox/core';
import { fetchCandles } from './data.js';
import { loadConfig, type ToolsConfig } from './config.js';

export type { AnalysisResult };

export async function analyze(
  symbol: string,
  runPine: PineEngineRunFn,
  period = '5y',
  cfg?: ToolsConfig,
): Promise<AnalysisResult> {
  const config = cfg ?? loadConfig();
  const candles = await fetchCandles(symbol, period, '1d');
  return analyzeCandles(symbol, candles, runPine, config.strategy);
}

export async function analyzeMulti(
  symbols: string[],
  runPine: PineEngineRunFn,
  period = '5y',
  cfg?: ToolsConfig,
): Promise<AnalysisResult[]> {
  const config = cfg ?? loadConfig();
  const results: AnalysisResult[] = [];
  for (const sym of symbols) {
    try {
      results.push(await analyze(sym, runPine, period, config));
    } catch (err) {
      console.error(`[${sym}] analysis failed: ${err}`);
    }
  }
  return results;
}
