/** Cockpit child-process entrypoint; platform CLIs keep their existing API. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createPineSimulation, type PineRuntimeMetadata, type PineSimulation, type SimulationSymbolMetadata } from './pine-simulation.js';
import { loadPineSimulationModule } from '../operate/strategy-loader.js';
import { getSettings } from '../config.js';

export interface PineBacktestRequest {
  source: string;
  symbols: string[];
  strategy?: string;
  period?: string;
  capital?: number;
  count?: number;
  range_mode?: string;
  range_period?: string;
  range_start?: string;
  range_end?: string;
  strategy_inputs?: Record<string, unknown>;
  symbol_metadata?: Record<string, SimulationSymbolMetadata>;
  pine_runtime?: Record<string, PineRuntimeMetadata>;
}

const PLATFORM_PERIODS: Record<string, string> = {
  '1m': 'OneMinute', '5m': 'FiveMinutes', '15m': 'FifteenMinutes', '30m': 'ThirtyMinutes',
  '1H': 'OneHour', '4H': 'FourHours', '1D': 'OneDay', '1W': 'OneWeek',
};

export async function preparePineBacktest(req: PineBacktestRequest): Promise<Map<string, PineSimulation>> {
  if (!['yahoo', 'etoro', 'mt5'].includes(req.source)) throw new Error(`Invalid backtest source: ${req.source}`);
  if (!Array.isArray(req.symbols) || !req.symbols.length) throw new Error('Select at least one backtest symbol.');
  if (req.symbols.some(symbol => typeof symbol !== 'string' || !/^[\w.\-/=^]+$/.test(symbol)
    || symbol.split('/').some(part => !part || part === '.' || part === '..'))) {
    throw new Error('Invalid backtest symbol path.');
  }
  const range = req.range_mode ?? 'count';
  if (!['count', 'period', 'dates'].includes(range)) throw new Error(`Invalid backtest range mode: ${range}`);
  if (req.source !== 'yahoo' && range !== 'count') throw new Error(`${req.source} Pine backtests currently support candle count ranges only.`);
  if (range === 'count' && req.count !== undefined && (!Number.isInteger(req.count) || req.count < 1)) {
    throw new Error('Backtest candle count must be a positive integer.');
  }
  if (range === 'dates' && (!req.range_start || !req.range_end
    || !Number.isFinite(Date.parse(req.range_start)) || !Number.isFinite(Date.parse(req.range_end))
    || Date.parse(req.range_start) >= Date.parse(req.range_end))) throw new Error('Backtest date range requires a valid start before the end.');
  if (range === 'period' && !req.range_period) throw new Error('Select a backtest lookback period.');
  const strategy = req.strategy || 'ArpaBox_Strategy.pine';
  const loaded = await loadPineSimulationModule(strategy);
  const runners = new Map<string, PineSimulation>();
  for (const symbol of req.symbols) {
    runners.set(symbol, await createPineSimulation({
      strategy, symbol, period: req.period ?? '1m', capital: req.capital,
      strategy_inputs: req.strategy_inputs, symbol_metadata: req.symbol_metadata?.[symbol],
      pine_runtime: req.pine_runtime?.[symbol],
    }, loaded));
  }
  if (new Set([...runners.values()].map(runner => runner.initialCapital)).size !== 1) {
    throw new Error('All backtest symbols must use the same initial capital.');
  }
  return runners;
}

export async function runPineBacktest(req: PineBacktestRequest): Promise<void> {
  const runners = await preparePineBacktest(req);
  const first = runners.get(req.symbols[0])!;
  for (const [symbol, runner] of runners) {
    console.log(`[arpabox] simulation=${JSON.stringify({ symbol, ...runner.simulation })}`);
  }
  const runId = process.env['ARPABOX_RUN_ID'] || `pine-${Date.now()}`;
  if (!/^[\w.-]+$/.test(runId)) throw new Error('Invalid backtest run ID.');
  process.env['ARPABOX_RUN_ID'] = runId;
  const platform = req.source === 'yahoo' ? 'tradingview' : req.source;
  const runDir = resolve(getSettings().workspaceRoot, 'logs', platform, 'backtest', runId);
  mkdirSync(runDir, { recursive: true });
  writeFileSync(resolve(runDir, 'manifest.json'), JSON.stringify({
    kind: 'run', schema_version: 1, name: runId, mode: 'bot', source: req.source,
    generated_at: new Date().toISOString(),
    params: { strategy: req.strategy || 'ArpaBox_Strategy.pine', timeframe: req.period ?? '1m', capital: first.initialCapital },
    simulation: Object.fromEntries([...runners].map(([symbol, runner]) => [symbol, runner.simulation])),
    pine_runtime_by_symbol: Object.fromEntries([...runners].map(([symbol, runner]) => [symbol, runner.pineRuntime])),
  }, null, 2));
  for (const [symbol, runner] of runners) {
    const symbolDir = resolve(runDir, symbol);
    mkdirSync(symbolDir, { recursive: true });
    writeFileSync(resolve(symbolDir, 'pine_runtime.json'), JSON.stringify(runner.pineRuntime, null, 2));
  }
  const adapter = req.source === 'etoro' ? await import('@arpabox/etoro')
    : req.source === 'mt5' ? await import('@arpabox/metatrader5')
      : await import('@arpabox/tradingview');
  const table = await adapter.backtestComparison(req.symbols, first.runPine, {
    period: PLATFORM_PERIODS[req.period ?? '1m'],
    count: req.count ?? 1000,
    initialCapital: first.initialCapital,
    rangePeriod: req.range_mode === 'period' ? req.range_period : undefined,
    start: req.range_mode === 'dates' ? req.range_start : undefined,
    end: req.range_mode === 'dates' ? req.range_end : undefined,
    runPineForSymbol: symbol => runners.get(symbol)!.runPine,
  });
  console.log(table);
  if (table.includes('| ERROR:')) throw new Error('One or more symbol backtests failed; see per-symbol errors above.');
}
