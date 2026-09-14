/**
 * MT5 backtester — fetches historical candles via the MT5 Python bridge,
 * runs the ArpaBox strategy via the shared Pine adapter, and writes per-symbol
 * + consolidated reports under `<logRoot>/logs/mt5/backtest/<runId>/`.
 *
 * Mirrors `@arpabox/tradingview` `runBacktest` / `backtestComparison` so the
 * cockpit `/backtest/run` API can dispatch to either platform with the same
 * `[arpabox] runId=…` and `[arpabox] progress=N/T` tagged-line protocol.
 */

import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
import {
  type BacktestResult,
  type Metrics,
  type MonteCarloResult,
  type PineEngineRunFn,
  computeMetrics,
  monteCarloEquity,
  generateReport,
  generateConsolidatedReport,
  normalizePineRuntimeTrades,
  saveBacktestCandles,
} from '@arpabox/core';
import { MT5BridgeClient } from './lib/mt5-bridge.js';
import { loadConfig, type AppConfig } from './config.js';

export interface MT5BacktestOutput {
  result: BacktestResult;
  metrics: Metrics;
  monteCarlo: MonteCarloResult;
  reportDir: string | null;
}

const MT5_BRIDGE_URL = process.env['MT5_BRIDGE_URL'] ?? 'http://localhost:8510';

export async function runBacktest(
  symbol: string,
  runPine: PineEngineRunFn,
  client: MT5BridgeClient,
  opts: { period?: string; count?: number; initialCapital?: number; cfg?: AppConfig; outputDir?: string } = {},
): Promise<MT5BacktestOutput> {
  const config = opts.cfg ?? loadConfig();
  const period = opts.period ?? 'OneHour';
  const count = opts.count ?? 1000;

  const candles = await client.getCandles(symbol, period, count);
  if (!candles || candles.length === 0) {
    throw new Error(`MT5 bridge returned no candles for ${symbol} (period=${period}, count=${count})`);
  }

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
  opts: { period?: string; count?: number; initialCapital?: number; cfg?: AppConfig;
    runPineForSymbol?: (symbol: string) => PineEngineRunFn } = {},
): Promise<string> {
  const cfg = opts.cfg ?? loadConfig();
  const client = new MT5BridgeClient(MT5_BRIDGE_URL);

  // Fail fast with a clear message if the bridge is unreachable.
  try {
    await client.initialize();
  } catch (err) {
    throw new Error(
      `MT5 bridge not reachable at ${MT5_BRIDGE_URL}: ${(err as Error).message}. ` +
      `Start the Python bridge before running an MT5 backtest.`,
    );
  }

  const fromEnv = (process.env['ARPABOX_RUN_ID'] ?? '').trim();
  let stamp: string;
  if (fromEnv && /^[\w.\-]+$/.test(fromEnv)) {
    stamp = fromEnv;
  } else {
    const now = new Date();
    stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
  }
  const logRoot = (process.env['ARPABOX_LOG_ROOT'] ?? '').trim() || '.';
  const runDir = resolve(logRoot, 'logs', 'mt5', 'backtest', stamp);
  mkdirSync(runDir, { recursive: true });

  console.log(`[arpabox] runId=${stamp} platform=mt5`);
  console.log(`[arpabox] progress=0/${symbols.length}`);

  const rows: string[] = [];
  const header = 'Symbol       | Trades | WinRate | NetPnL     | Sharpe | MaxDD   | PF   | Expect | Kelly | MC Med   | MC Ruin';
  const sep    = '-------------|--------|---------|------------|--------|---------|------|--------|-------|----------|--------';
  rows.push(header, sep);

  for (const [idx, sym] of symbols.entries()) {
    console.log(`[arpabox] progress=${idx}/${symbols.length} symbol=${sym}`);
    try {
      const { metrics: m, monteCarlo: mc } = await runBacktest(sym, opts.runPineForSymbol?.(sym) ?? runPine, client, {
        ...opts, cfg, outputDir: runDir,
      });
      rows.push(
        `${sym.padEnd(13)}| ${String(m.totalTrades).padStart(6)} | ${(m.winRate * 100).toFixed(1).padStart(6)}% | ${m.netPnl.toFixed(2).padStart(10)} | ${m.sharpeRatio.toFixed(2).padStart(6)} | ${(m.maxDrawdownPct * 100).toFixed(1).padStart(5)}% | ${m.profitFactor.toFixed(2).padStart(4)} | ${m.expectancy.toFixed(2).padStart(6)} | ${(m.kellyFraction * 100).toFixed(1).padStart(4)}% | ${mc.medianFinalEquity.toFixed(0).padStart(8)} | ${(mc.probRuin * 100).toFixed(1).padStart(5)}%`,
      );
    } catch (err) {
      rows.push(`${sym.padEnd(13)}| ERROR: ${(err as Error).message ?? err}`);
    }
  }
  console.log(`[arpabox] progress=${symbols.length}/${symbols.length}`);

  generateConsolidatedReport(runDir, opts.period ?? 'OneHour', opts.count ?? 0);

  // Best-effort cleanup; ignore failures so the report still surfaces.
  try { await client.close(); } catch { /* noop */ }

  return rows.join('\n');
}
