/**
 * eToro backtester — fetches historical candles from the eToro Public REST API,
 * runs the ArpaBox strategy via the shared Pine adapter, and writes per-symbol
 * + consolidated reports under `<logRoot>/logs/etoro/backtest/<runId>/`.
 *
 * Mirrors `@arpabox/tradingview` `runBacktest` / `backtestComparison` so the
 * cockpit `/backtest/run` API can dispatch to either platform with the same
 * `[arpabox] runId=…` and `[arpabox] progress=N/T` tagged-line protocol.
 */

import { resolve } from 'node:path';
import { mkdirSync, readFileSync, existsSync } from 'node:fs';
import {
  type BacktestResult,
  type Metrics,
  type MonteCarloResult,
  type Candle,
  type PineEngineRunFn,
  computeMetrics,
  monteCarloEquity,
  generateReport,
  generateConsolidatedReport,
  normalizePineRuntimeTrades,
  saveBacktestCandles,
} from '@arpabox/core';
import { EtoroClient } from './lib/client.js';
import { loadConfig, type AppConfig } from './config.js';

export interface EtoroBacktestOutput {
  result: BacktestResult;
  metrics: Metrics;
  monteCarlo: MonteCarloResult;
  reportDir: string | null;
}

interface RawEtoroCandle {
  fromDate?: string;
  timestamp?: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

/** Resolve the workspace root from env var, falling back to cwd. */
function workspaceRoot(): string {
  const env = (process.env['ARPABOX_LOG_ROOT'] ?? '').trim();
  return env || process.cwd();
}

/** Build a `symbol -> instrument_id` map from the platform instruments file. */
function loadInstrumentMap(): Map<string, number> {
  const path = resolve(workspaceRoot(), 'scripts/platforms/etoro/config/instruments.json');
  if (!existsSync(path)) return new Map();
  const data = JSON.parse(readFileSync(path, 'utf-8')) as { instruments?: Array<Record<string, unknown>> };
  const map = new Map<string, number>();
  for (const inst of data.instruments ?? []) {
    const sym = inst['symbol'] as string | undefined;
    const id = inst['instrument_id'] as number | undefined;
    if (sym && typeof id === 'number') map.set(sym, id);
  }
  return map;
}

/** Convert raw eToro candles into the canonical `Candle` shape (oldest first). */
function parseCandles(raw: RawEtoroCandle[]): Candle[] {
  // eToro returns newest first when direction='desc'. Reverse to chronological.
  const ordered = [...raw].reverse();
  return ordered.map((r) => ({
    timestamp: String(r.fromDate ?? r.timestamp ?? ''),
    open: Number(r.open),
    high: Number(r.high),
    low: Number(r.low),
    close: Number(r.close),
    volume: Number(r.volume ?? 0),
  }));
}

async function downloadCandles(
  client: EtoroClient,
  instrumentId: number,
  period: string,
  count: number,
): Promise<Candle[]> {
  const data = await client.getCandles(instrumentId, 'desc', period, count);
  const outer = (data['candles'] ?? []) as Array<Record<string, unknown>>;
  let raw: RawEtoroCandle[];
  if (outer.length > 0 && typeof outer[0] === 'object' && 'candles' in outer[0]) {
    raw = (outer[0]['candles'] as RawEtoroCandle[]) ?? [];
  } else {
    raw = outer as unknown as RawEtoroCandle[];
  }
  return parseCandles(raw);
}

export async function runBacktest(
  symbol: string,
  runPine: PineEngineRunFn,
  client: EtoroClient,
  instrumentMap: Map<string, number>,
  opts: { period?: string; count?: number; initialCapital?: number; cfg?: AppConfig; outputDir?: string } = {},
): Promise<EtoroBacktestOutput> {
  const config = opts.cfg ?? loadConfig();
  const period = opts.period ?? 'OneHour';
  const count = opts.count ?? 1000;

  const instrumentId = instrumentMap.get(symbol);
  if (instrumentId == null) {
    throw new Error(
      `Unknown eToro symbol "${symbol}" — not present in scripts/platforms/etoro/config/instruments.json. ` +
      `Add it with its numeric instrument_id and retry.`,
    );
  }

  const candles = await downloadCandles(client, instrumentId, period, count);
  if (candles.length === 0) {
    throw new Error(`eToro returned no candles for ${symbol} (id=${instrumentId}, period=${period}, count=${count})`);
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

/**
 * Run the strategy against multiple symbols and produce a comparison table plus
 * per-run report directory. Emits the same tagged stdout lines as the
 * TradingView backtester so the cockpit SSE stream can parse progress
 * uniformly.
 */
export async function backtestComparison(
  symbols: string[],
  runPine: PineEngineRunFn,
  opts: { period?: string; count?: number; initialCapital?: number; cfg?: AppConfig;
    runPineForSymbol?: (symbol: string) => PineEngineRunFn } = {},
): Promise<string> {
  const cfg = opts.cfg ?? loadConfig();
  if (!cfg.keys.apiKey || (!cfg.keys.userKeyDemo && !cfg.keys.userKeyReal)) {
    throw new Error(
      'eToro credentials missing: set ETORO_API_KEY and ETORO_USER_KEY_DEMO (or _REAL) in your environment ' +
      '(see arpabox.credentials.toml or scripts/platforms/etoro/.env).',
    );
  }
  const userKey = cfg.keys.userKeyDemo || cfg.keys.userKeyReal;
  const client = new EtoroClient(cfg.keys.apiKey, userKey);
  const instrumentMap = loadInstrumentMap();

  const fromEnv = (process.env['ARPABOX_RUN_ID'] ?? '').trim();
  let stamp: string;
  if (fromEnv && /^[\w.\-]+$/.test(fromEnv)) {
    stamp = fromEnv;
  } else {
    const now = new Date();
    stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
  }
  const logRoot = (process.env['ARPABOX_LOG_ROOT'] ?? '').trim() || '.';
  const runDir = resolve(logRoot, 'logs', 'etoro', 'backtest', stamp);
  mkdirSync(runDir, { recursive: true });

  console.log(`[arpabox] runId=${stamp} platform=etoro`);
  console.log(`[arpabox] progress=0/${symbols.length}`);

  const rows: string[] = [];
  const header = 'Symbol       | Trades | WinRate | NetPnL     | Sharpe | MaxDD   | PF   | Expect | Kelly | MC Med   | MC Ruin';
  const sep    = '-------------|--------|---------|------------|--------|---------|------|--------|-------|----------|--------';
  rows.push(header, sep);

  for (const [idx, sym] of symbols.entries()) {
    console.log(`[arpabox] progress=${idx}/${symbols.length} symbol=${sym}`);
    try {
      const { metrics: m, monteCarlo: mc } = await runBacktest(sym, opts.runPineForSymbol?.(sym) ?? runPine, client, instrumentMap, {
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

  return rows.join('\n');
}
