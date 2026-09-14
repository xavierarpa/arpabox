/**
 * Backtester — run ArpaBox strategy on historical data and generate reports.
 */

import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
import {
  type BacktestResult,
  type Metrics,
  type MonteCarloResult,
  computeMetrics,
  monteCarloEquity,
  generateReport,
  generateConsolidatedReport,
  normalizePineRuntimeTrades,
  saveBacktestCandles,
  type PineEngineRunFn,
} from '@arpabox/core';
import { fetchCandles, fetchCandlesCount, fetchCandlesRange } from './data.js';
import { loadConfig, type ToolsConfig } from './config.js';

export interface BacktestOutput {
  result: BacktestResult;
  metrics: Metrics;
  monteCarlo: MonteCarloResult;
  reportDir: string | null;
}

function resolveYahooInterval(period: string | undefined): string {
  switch (period) {
    case 'OneMinute': return '1m';
    case 'FiveMinutes': return '5m';
    case 'FifteenMinutes': return '15m';
    case 'ThirtyMinutes': return '30m';
    case 'OneHour': return '1h';
    case 'FourHours': return '4h';
    case 'OneDay': return '1d';
    case 'OneWeek': return '1wk';
    default: return '1d';
  }
}

export async function runBacktest(
  symbol: string,
  runPine: PineEngineRunFn,
  opts: {
    period?: string;
    count?: number;
    rangePeriod?: string;
    start?: string;
    end?: string;
    initialCapital?: number;
    cfg?: ToolsConfig;
    outputDir?: string;
  } = {},
): Promise<BacktestOutput> {
  const config = opts.cfg ?? loadConfig();
  const interval = resolveYahooInterval(opts.period);

  // Fetch candles
  const candles = opts.start && opts.end
    ? await fetchCandlesRange(symbol, opts.start, opts.end, interval)
    : opts.rangePeriod
      ? await fetchCandles(symbol, opts.rangePeriod, interval)
      : await fetchCandlesCount(symbol, opts.count ?? 1000, interval);
  if (candles.length === 0) {
    throw new Error(`Yahoo Finance returned no candles for ${symbol} (period=${opts.period ?? 'OneDay'}, interval=${interval})`);
  }

  // Run strategy via PineEngine adapter
  const candleDicts = candles.map((c) => ({
    o: c.open, h: c.high, l: c.low, c: c.close, v: c.volume, t: c.timestamp,
  }));
  const pineResult = runPine(candleDicts);
  const trades = normalizePineRuntimeTrades(pineResult.trades);

  const equity = pineResult.equityCurve;
  const initialCapital = opts.initialCapital ?? config.backtest.initial_capital ?? 10_000;

  const btResult: BacktestResult = {
    trades,
    equityCurve: equity,
    initialCapital,
  };

  const pnls = btResult.trades.map((t) => {
    if (t.pnl !== undefined) return t.pnl;
    const exit = t.exitPrice ?? t.entryPrice;
    return t.direction === 'LONG' ? exit - t.entryPrice : t.entryPrice - exit;
  });

  const metrics = computeMetrics(pnls, equity, initialCapital);
  const monteCarlo = monteCarloEquity(
    pnls,
    initialCapital,
    config.backtest.monte_carlo_iterations ?? 1000,
  );

  let reportDir: string | null = null;
  if (opts.outputDir) {
    reportDir = resolve(opts.outputDir, symbol);
    mkdirSync(reportDir, { recursive: true });
    saveBacktestCandles(candles, reportDir);
    generateReport(btResult, reportDir, config.backtest.monte_carlo_iterations ?? 1000);
  }

  return { result: btResult, metrics, monteCarlo, reportDir };
}

export async function backtestComparison(
  symbols: string[],
  runPine: PineEngineRunFn,
  opts: {
    period?: string;
    count?: number;
    rangePeriod?: string;
    start?: string;
    end?: string;
    initialCapital?: number;
    cfg?: ToolsConfig;
    runPineForSymbol?: (symbol: string) => PineEngineRunFn;
  } = {},
): Promise<string> {
  // Allow callers (the cockpit /backtest/run API) to predetermine the runId
  // so they can register the child process before its output exists. Falls
  // back to a wall-clock stamp for direct CLI invocations.
  const fromEnv = (process.env['ARPABOX_RUN_ID'] ?? '').trim();
  let stamp: string;
  if (fromEnv && /^[\w.\-]+$/.test(fromEnv)) {
    stamp = fromEnv;
  } else {
    const now = new Date();
    stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
  }
  // Allow callers to anchor the logs directory; default to the spawn cwd so
  // direct CLI invocations still work without any env setup.
  const logRoot = (process.env['ARPABOX_LOG_ROOT'] ?? '').trim() || '.';
  const runDir = resolve(logRoot, 'logs', 'tradingview', 'backtest', stamp);
  mkdirSync(runDir, { recursive: true });

  // Tagged line so callers (e.g. the cockpit /backtest/run API) can parse the runId
  // without scanning the filesystem afterwards.
  console.log(`[arpabox] runId=${stamp} platform=tradingview`);
  console.log(`[arpabox] progress=0/${symbols.length}`);

  const rows: string[] = [];
  const header = 'Symbol       | Trades | WinRate | NetPnL     | Sharpe | MaxDD   | PF   | Expect | Kelly | MC Med   | MC Ruin';
  const sep    = '-------------|--------|---------|------------|--------|---------|------|--------|-------|----------|--------';
  rows.push(header, sep);

  for (const [idx, sym] of symbols.entries()) {
    console.log(`[arpabox] progress=${idx}/${symbols.length} symbol=${sym}`);
    try {
      const { metrics: m, monteCarlo: mc } = await runBacktest(sym, opts.runPineForSymbol?.(sym) ?? runPine, {
        ...opts,
        outputDir: runDir,
      });
      rows.push(
        `${sym.padEnd(13)}| ${String(m.totalTrades).padStart(6)} | ${(m.winRate * 100).toFixed(1).padStart(6)}% | ${m.netPnl.toFixed(2).padStart(10)} | ${m.sharpeRatio.toFixed(2).padStart(6)} | ${(m.maxDrawdownPct * 100).toFixed(1).padStart(5)}% | ${m.profitFactor.toFixed(2).padStart(4)} | ${m.expectancy.toFixed(2).padStart(6)} | ${(m.kellyFraction * 100).toFixed(1).padStart(4)}% | ${mc.medianFinalEquity.toFixed(0).padStart(8)} | ${(mc.probRuin * 100).toFixed(1).padStart(5)}%`,
      );
    } catch (err) {
      rows.push(`${sym.padEnd(13)}| ERROR: ${err}`);
    }
  }
  console.log(`[arpabox] progress=${symbols.length}/${symbols.length}`);

  // Consolidated report
  const period = opts.period ?? 'OneDay';
  generateConsolidatedReport(runDir, period, opts.count ?? 0);

  return rows.join('\n');
}
