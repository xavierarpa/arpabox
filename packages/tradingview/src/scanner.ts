/**
 * Scanner — screen multiple symbols for active signals and trends.
 */

import { DEFAULT_WATCHLIST, type AnalysisResult, type PineEngineRunFn } from '@arpabox/core';
import { analyze } from './analyzer.js';
import { loadConfig, type ToolsConfig } from './config.js';

export interface ScanOptions {
  symbols?: string[];
  period?: string;
  cfg?: ToolsConfig;
  runPine: PineEngineRunFn;
  onlySignals?: boolean;
  onlyTrend?: 'BULLISH' | 'BEARISH';
}

export async function scan(opts: ScanOptions): Promise<AnalysisResult[]> {
  const config = opts.cfg ?? loadConfig();
  const symbols = opts.symbols ?? DEFAULT_WATCHLIST;
  const period = opts.period ?? '5y';

  let results: AnalysisResult[] = [];
  for (const sym of symbols) {
    try {
      results.push(await analyze(sym, opts.runPine, period, config));
    } catch {
      // skip failed symbols
    }
  }

  if (opts.onlySignals) {
    results = results.filter((r) => r.signal != null);
  }
  if (opts.onlyTrend) {
    results = results.filter((r) => r.trend === opts.onlyTrend);
  }

  return results;
}

export function scanReport(results: AnalysisResult[]): string {
  if (results.length === 0) return 'No results.';

  const header = 'Symbol       | Trend     | Signal | Price     | MA500     | Box';
  const sep    = '-------------|-----------|--------|-----------|-----------|------------';
  const lines = [header, sep];

  for (const r of results) {
    const trend = r.trend === 'BULLISH' ? '🟢 BULL' : r.trend === 'BEARISH' ? '🔴 BEAR' : '⚪ —';
    const sig = r.signal != null ? '⚡' : ' ';
    const price = r.lastPrice?.toFixed(2) ?? '—';
    const ma = r.ma500Value?.toFixed(2) ?? '—';
    const box = r.activeBox
      ? `${r.activeBox.bottom.toFixed(2)}–${r.activeBox.top.toFixed(2)}`
      : '—';
    lines.push(
      `${(r.symbol ?? '???').padEnd(13)}| ${trend.padEnd(10)}| ${sig.padEnd(7)}| ${price.padStart(9)} | ${ma.padStart(9)} | ${box}`,
    );
  }

  return lines.join('\n');
}
