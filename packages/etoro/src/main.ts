#!/usr/bin/env node
/**
 * eToro CLI — currently exposes the `backtest` command consumed by the
 * cockpit `/backtest/run` endpoint. Mirrors `@arpabox/tradingview` `main()`
 * so the spawn machinery on the backend can dispatch identically.
 */

import { Command } from 'commander';
import { makeRunPine } from '@arpabox/tradingview';
import { backtestComparison } from './backtester.js';

const program = new Command()
  .name('etoro')
  .description('ArpaBox eToro tools')
  .version('0.1.0');

program
  .command('backtest')
  .description('Run backtest against historical eToro candles')
  .argument('<symbols...>', 'Symbols to backtest (must exist in scripts/platforms/etoro/config/instruments.json)')
  .option('-p, --period <period>', 'Candle period (OneMinute, OneHour, OneDay, …)', 'OneHour')
  .option('-c, --count <count>', 'Number of candles per symbol', (v) => Number(v), 1000)
  .option('--strategy <file>', 'Strategy JS file under scripts/pines/js/', 'ArpaBox_Strategy.js')
  // The flags below are accepted for parity with the TradingView CLI so the
  // cockpit can pass the same argv shape — they are not yet wired into the
  // backtest pipeline (capital/risk live in arpabox.toml today).
  .option('--capital <n>', 'Initial capital (informational)')
  .option('--risk-pct <n>', 'Risk per trade as fraction (informational)')
  .option('--max-trades <n>', 'Max concurrent trades (informational)')
  .option('--session <s>', 'Session filter (always|strict|extended)')
  .option('--no-cache', 'Skip candle cache (no-op for now)')
  .option('--range-period <p>', 'Yahoo-style period (ignored — eToro only supports count)')
  .option('--from <date>', 'Date range start (ignored — eToro only supports count)')
  .option('--to <date>', 'Date range end (ignored — eToro only supports count)')
  .action(async (symbols: string[], opts: { period: string; count: number; strategy: string }) => {
    const runPine = makeRunPine(opts.strategy);
    const table = await backtestComparison(symbols, runPine, {
      period: opts.period,
      count: opts.count,
    });
    console.log(table);
  });

export function main(): void {
  program.parse();
}
