#!/usr/bin/env node
/**
 * TradingView CLI — analyze, scan, backtest, price.
 *
 * LLM commands (ask, debate, commentary) are stubs pending LLMAnalyst migration.
 */

import { Command } from 'commander';
import { DEFAULT_WATCHLIST, type PineEngineRunFn } from '@arpabox/core';
import { loadConfig } from './config.js';
import { analyze, analyzeMulti, type AnalysisResult } from './analyzer.js';
import { scan, scanReport } from './scanner.js';
import { backtestComparison } from './backtester.js';
import { getLatestPrice } from './data.js';

function formatAnalysis(r: AnalysisResult): string {
  const trend = r.trend === 'BULLISH' ? '🟢 BULLISH' : r.trend === 'BEARISH' ? '🔴 BEARISH' : '⚪ UNDEFINED';
  const lines = [
    `${r.symbol} — ${trend}`,
    `  Price: ${r.lastPrice.toFixed(2)}  MA500: ${r.ma500Value.toFixed(2)}`,
  ];
  if (r.activeBox) {
    lines.push(`  Box: ${r.activeBox.bottom.toFixed(2)} – ${r.activeBox.top.toFixed(2)} (${r.activeBox.phase})`);
  }
  if (r.signal) {
    lines.push(`  Signal: ${r.signal.type} ${r.signal.direction} @ ${r.signal.entryPrice.toFixed(2)}  SL=${r.signal.slPrice.toFixed(2)}  R:R=${r.signal.riskReward}`);
  }
  if (r.invalidation) {
    lines.push(`  ⚠ ${r.invalidation}`);
  }
  return lines.join('\n');
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function getRunPine(): PineEngineRunFn {
  // TODO: wire up PineEngine JS adapter once pine2js runtime is ready
  throw new Error('PineEngine JS runtime not yet wired. Pass runPine adapter.');
}

const program = new Command()
  .name('tradingview')
  .description('ArpaBox TradingView tools')
  .version('0.1.0');

program
  .command('analyze')
  .description('Run full ArpaBox analysis on symbols')
  .argument('<symbols...>', 'Symbols to analyze')
  .option('-p, --period <period>', 'Data period', '5y')
  .action(async (symbols: string[], opts: { period: string }) => {
    const runPine = getRunPine();
    const results = await analyzeMulti(symbols, runPine, opts.period);
    for (const r of results) console.log(formatAnalysis(r));
  });

program
  .command('scan')
  .description('Scan watchlist for active signals')
  .option('-s, --symbols <symbols...>', 'Symbols (default: watchlist)')
  .option('-p, --period <period>', 'Data period', '5y')
  .option('--signals-only', 'Only show symbols with active signals')
  .option('--trend <dir>', 'Filter by trend (BULLISH/BEARISH)')
  .action(async (opts: { symbols?: string[]; period: string; signalsOnly?: boolean; trend?: string }) => {
    const runPine = getRunPine();
    const results = await scan({
      runPine,
      symbols: opts.symbols,
      period: opts.period,
      onlySignals: opts.signalsOnly,
      onlyTrend: opts.trend as 'BULLISH' | 'BEARISH' | undefined,
    });
    console.log(scanReport(results));
    const withSignals = results.filter((r) => r.signal != null).length;
    console.log(`\n${results.length} symbols scanned, ${withSignals} with active signals`);
  });

program
  .command('backtest')
  .description('Run backtest comparison on symbols')
  .argument('<symbols...>', 'Symbols to backtest')
  .option('-p, --period <period>', 'Data period', '5y')
  .action(async (symbols: string[], opts: { period: string }) => {
    const runPine = getRunPine();
    const table = await backtestComparison(symbols, runPine, { period: opts.period });
    console.log(table);
  });

program
  .command('price')
  .description('Get latest prices for symbols')
  .argument('[symbols...]', 'Symbols (default: watchlist)')
  .action(async (symbols: string[]) => {
    const syms = symbols.length > 0 ? symbols : DEFAULT_WATCHLIST;
    for (const sym of syms) {
      try {
        const p = await getLatestPrice(sym);
        const emoji = p.changePct > 0 ? '🟢' : p.changePct < 0 ? '🔴' : '⚪';
        console.log(
          `${emoji} ${sym.padEnd(10)} ${p.price.toFixed(2).padStart(10)} ${p.changePct >= 0 ? '+' : ''}${p.changePct.toFixed(2)}%  Day: ${p.dayLow.toFixed(2)}–${p.dayHigh.toFixed(2)}  52w: ${p.fiftyTwoWeekLow.toFixed(2)}–${p.fiftyTwoWeekHigh.toFixed(2)}`,
        );
      } catch (err) {
        console.error(`${sym}: ${err}`);
      }
    }
  });

export function main(): void {
  program.parse();
}
