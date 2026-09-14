import { resolve } from 'node:path';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

const { files, workspace, candleFetch, comparison, execute, spawn } = vi.hoisted(() => ({
  files: new Map<string, string>(),
  workspace: process.cwd(),
  candleFetch: vi.fn(),
  comparison: vi.fn(),
  execute: vi.fn(),
  spawn: vi.fn(),
}));

vi.mock('node:child_process', () => ({ execFile: execute, spawn }));
vi.mock('../alerts/index.js', () => ({ emitAlert: vi.fn() }));
vi.mock('../config.js', () => ({
  getSettings: () => ({ workspaceRoot: resolve(workspace, '..', '..'), arpaboxConfig: {} }),
}));
vi.mock('@arpabox/tradingview', async () => ({
  ...await import(new URL('../../../../packages/tradingview/src/runtime/pine-adapter.ts', import.meta.url).href),
  backtestComparison: comparison,
}));
vi.mock('../mt5/index.js', () => ({
  bridgeCall: vi.fn(() => { throw new Error('Unexpected broker call'); }),
  getTerminalManager: vi.fn(() => { throw new Error('Unexpected terminal access'); }),
}));
vi.mock('node:fs', async importOriginal => {
  const actual = await importOriginal<typeof import('node:fs')>();
  return {
    ...actual,
    readFileSync: vi.fn((path: Parameters<typeof actual.readFileSync>[0], ...args: unknown[]) => {
      if (files.has(String(path))) return files.get(String(path));
      return (actual.readFileSync as (...args: unknown[]) => unknown)(path, ...args);
    }),
    realpathSync: (path: string) => files.has(String(path)) ? String(path) : actual.realpathSync(path),
    mkdirSync: vi.fn(),
    writeFileSync: vi.fn((path: string, data: string) => { files.set(String(path), String(data)); }),
  };
});

import { readFileSync } from 'node:fs';
import simulator from './simulator.js';
import backtest from './backtest.js';
import { preparePineBacktest, runPineBacktest } from './pine-backtest.js';
import { createPineSimulation } from './pine-simulation.js';
import { generateReport, normalizePineRuntimeTrades, type PineEngineRunFn } from '@arpabox/core';
import { loadStrategyModule, loadPineSimulationModule } from '../operate/strategy-loader.js';

const root = resolve(workspace, '..', '..');
const sourcePath = resolve(root, 'scripts', 'pines', 'pine', 'SimulationFixture.pine');
const stalePath = resolve(root, 'scripts', 'pines', 'js', 'SimulationFixture.js');
const metadata = { minTick: 0.25, pointValue: 3, timezone: 'UTC' };
const start = Date.parse('2026-09-01T09:00:00Z') / 1000;
const candles = [100, 100, 110].map((open, index) => ({
  t: new Date((start + index * 3600) * 1000).toISOString(),
  o: open, h: open + 1, l: open - 1, c: open, v: 10,
}));
const source = `//@version=6
strategy("Simulation fixture", default_qty_type=strategy.fixed, default_qty_value=2, commission_type=strategy.commission.percent, commission_value=1, slippage=1)
if bar_index == 0 and timeframe.period == "60" and syminfo.mintick == 0.25
    strategy.entry("Long", strategy.long)
if bar_index == 1
    strategy.close("Long")
`;

async function run(overrides: Record<string, unknown> = {}) {
  return simulator.request('/simulator/run', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      source: 'yahoo', symbol: 'FIXTURE', strategy: 'SimulationFixture.pine',
      period: '1H', count: 3, capital: 1000, symbol_metadata: metadata, ...overrides,
    }),
  });
}

beforeEach(() => {
  files.clear();
  files.set(sourcePath, source);
  files.set(stalePath, 'throw new Error("Stale generated JS must not run")');
  vi.mocked(readFileSync).mockClear();
  comparison.mockReset();
  execute.mockReset();
  spawn.mockReset();
  candleFetch.mockReset().mockResolvedValue(new Response(JSON.stringify({
    chart: { result: [{
      timestamp: candles.map(c => Date.parse(c.t) / 1000),
      indicators: { quote: [{
        open: candles.map(c => c.o), high: candles.map(c => c.h),
        low: candles.map(c => c.l), close: candles.map(c => c.c), volume: candles.map(c => c.v),
      }] },
    }] },
  })));
  vi.stubGlobal('fetch', candleFetch);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('source-based Cockpit Bot simulation', () => {
  it.each(['SimulationFixture.pine', 'SimulationFixture.js'])('uses fresh source and declaration sizing/costs for %s', async strategy => {
    const response = await run({ strategy });
    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result.trades).toHaveLength(1);
    expect(result.trades[0]).toMatchObject({ entry_bar: 1, exit_bar: 2, entry_price: 100.25, exit_price: 109.75, qty: 2, point_value: 3 });
    expect(result.trades[0].risk_amount).toBeUndefined();
    expect(result.summary.pnl).toBeCloseTo(44.4);
    expect(result.bars[2].equity).toBeCloseTo(1044.4);
    expect(result.simulation).toMatchObject({
      execution_mode: 'offline', source: 'SimulationFixture.pine', timeframe: '60',
      symbol_metadata: metadata, initial_capital: 1000,
      strategy_options: { default_qty_type: 'fixed', default_qty_value: 2, commission_value: 1, slippage: 1 },
    });
    expect(result.simulation.source_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(result.pine_runtime).toEqual({ ...metadata, timeframe: '60', initialCapital: 1000 });
    expect(result.simulation.assumptions.join(' ')).toContain('not TradingView equivalence');
    expect(vi.mocked(readFileSync).mock.calls.some(([path]) => String(path) === stalePath)).toBe(false);
  });

  it('reflects source edits immediately instead of using a compiled-module cache', async () => {
    const first = await createPineSimulation({ strategy: 'SimulationFixture.js', symbol: 'FIXTURE', period: '1H', capital: 1000, symbol_metadata: metadata });
    files.set(sourcePath, source.replace('default_qty_value=2', 'default_qty_value=4'));
    const second = await createPineSimulation({ strategy: 'SimulationFixture.js', symbol: 'FIXTURE', period: '1H', capital: 1000, symbol_metadata: metadata });
    expect(second.simulation.source_hash).not.toBe(first.simulation.source_hash);
    expect((second.runPine(candles).trades[0] as { pnl: number }).pnl).toBeCloseTo(88.8);
  });

  it('accepts explicit runtime metadata without inventing separate broker metadata', async () => {
    const response = await run({
      symbol_metadata: undefined, capital: undefined,
      pine_runtime: { ...metadata, timeframe: '60', initialCapital: 1000 },
    });
    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result.pine_runtime).toEqual({ ...metadata, timeframe: '60', initialCapital: 1000 });
    expect(result.summary.pnl).toBeCloseTo(44.4);
  });

  it('uses percent-of-equity declaration sizing with caller capital and point value', async () => {
    files.set(sourcePath, source.replace('strategy.fixed, default_qty_value=2', 'strategy.percent_of_equity, default_qty_value=10')
      .replace('commission_value=1, slippage=1', 'commission_value=0, slippage=0'));
    const response = await run({ capital: 6000 });
    const result = await response.json();
    expect(response.status).toBe(200);
    expect(result.summary.pnl).toBeCloseTo(60);
  });

  it('reports known original-stop risk in cash using actual Pine quantity and explicit point value', async () => {
    files.set(sourcePath, source.replace('strategy.entry("Long", strategy.long)', 'strategy.entry("Long", strategy.long)\n    strategy.exit("Protection", "Long", stop=95)'));
    const response = await run({ risk_pct: 0.8 });
    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result.trades[0]).toMatchObject({ qty: 2, point_value: 3, risk_amount: 31.5 });
    expect(result.trades[0].risk_amount).not.toBe(1000 * 0.01);
    expect(result.summary.pnl).toBeCloseTo(44.4);
  });

  it('applies only explicitly named Pine inputs, not unrelated generic execution controls', async () => {
    files.set(sourcePath, source.replace('if bar_index == 0', 'enabled = input.bool(false, "Enable entry")\nif enabled and bar_index == 0'));
    const response = await run({
      strategy_inputs: { 'Enable entry': true }, risk_pct: 0.8, max_trades: 500, session: 'strict',
    });
    expect(response.status).toBe(200);
    expect((await response.json()).summary.pnl).toBeCloseTo(44.4);
  });

  it('accepts input variable names as used by the Tester settings form', async () => {
    files.set(sourcePath, source.replace('if bar_index == 0', 'enabled = input.bool(false, "Enable entry")\nif enabled and bar_index == 0'));
    const response = await run({ strategy_inputs: { enabled: true } });
    expect(response.status).toBe(200);
    expect((await response.json()).summary.pnl).toBeCloseTo(44.4);
  });

  it('passes millisecond timestamps to the exact runtime for real UTC session evaluation', async () => {
    files.set(sourcePath, source.replace('bar_index == 0',
      `bar_index == 0 and time == ${start * 1000} and not na(time("", "0900-1000"))`));
    const response = await run();
    expect(response.status).toBe(200);
    expect((await response.json()).trades).toHaveLength(1);
    const runner = await createPineSimulation({
      strategy: 'SimulationFixture.pine', symbol: 'FIXTURE', period: '1H', capital: 1000, symbol_metadata: metadata,
    });
    const result = runner.runPine(candles.map(candle => ({ ...candle, t: Date.parse(candle.t) })));
    expect(result.trades).toHaveLength(1);
    expect((result.trades[0] as { entryTime: number }).entryTime).toBe(Date.parse(candles[1].t));
  });

  it('clones input and style records for every run rather than mutating loaded source settings', async () => {
    files.set(sourcePath, source.replace('if bar_index == 0', 'marker = input.int(1, "Marker")\nif bar_index == 0'));
    const loaded = await loadPineSimulationModule('SimulationFixture.pine');
    loaded.settings.styles.push({ key: 'fixtureColor', value: 'red' });
    const original = structuredClone(loaded.settings);
    const seen: unknown[] = [];
    const runner = await createPineSimulation({
      strategy: 'SimulationFixture.pine', symbol: 'FIXTURE', period: '1H', symbol_metadata: metadata,
    }, {
      ...loaded,
      pineMain: rt => {
        const settings = (rt as unknown as { settings: { inputs: Array<{ value: unknown }>; styles: Array<{ value: unknown }> } }).settings;
        seen.push(settings.inputs[0].value);
        settings.inputs[0].value = 999;
        settings.styles[0].value = 'blue';
        return loaded.pineMain(rt);
      },
    });
    runner.runPine(candles);
    runner.runPine(candles);
    expect(seen).toEqual([1, 999, 999, 1, 999, 999]);
    expect(loaded.settings).toEqual(original);
  });

  it('does not certify an offline-only source for autonomous broker execution', async () => {
    expect((await run()).status).toBe(200);
    await expect(loadStrategyModule('SimulationFixture.pine')).rejects.toThrow(/stop-loss|Unsupported Pine autonomous/);
  });

  it('does not silently substitute UTC for a supplied exchange timezone', async () => {
    files.set(sourcePath, source.replace('bar_index == 0', 'not na(time("", "0900-1000")) and bar_index == 0'));
    const response = await run({ symbol_metadata: { ...metadata, timezone: 'America/New_York' } });
    expect(response.status).toBe(500);
    expect((await response.json()).error).toContain('Unsupported time() timezone: America/New_York');
  });

  it.each([['1m', '1'], ['5m', '5'], ['15m', '15'], ['30m', '30'], ['1H', '60'], ['4H', '240'], ['1D', '1D'], ['1W', '1W']])(
    'passes requested %s as Pine resolution %s', async (period, pinePeriod) => {
      files.set(sourcePath, source.replace('timeframe.period == "60"', `timeframe.period == "${pinePeriod}"`));
      const runner = await createPineSimulation({
        strategy: 'SimulationFixture.pine', symbol: 'FIXTURE', period, symbol_metadata: metadata,
      });
      expect(runner.runPine(candles).trades).toHaveLength(1);
      expect(runner.simulation.timeframe).toBe(pinePeriod);
    },
  );

  it.each([
    [{ symbol_metadata: null }, /requires positive minTick and pointValue/],
    [{ symbol_metadata: { ...metadata, minTick: 0 } }, /requires positive minTick/],
    [{ symbol_metadata: { ...metadata, pointValue: -1 } }, /requires positive minTick/],
    [{ symbol_metadata: { ...metadata, timezone: '' } }, /explicit timezone/],
    [{ symbol_metadata: { ...metadata, timezone: 'Not\/AZone' } }, /Invalid symbol timezone/],
    [{ capital: -1 }, /capital must be a positive/],
    [{ period: '13m' }, /Invalid period/],
    [{ period: '__proto__' }, /Invalid period/],
    [{ pine_runtime: { timeframe: '240' } }, /must match the selected chart period/],
    [{ pine_runtime: { initialCapital: 500 } }, /conflicts with the requested simulation capital/],
    [{ pine_runtime: { pointValue: 999 } }, /conflicts with symbol_metadata.pointValue/],
  ])('rejects invalid metadata before accessing a data provider: %j', async (overrides, message) => {
    const response = await run(overrides);
    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(message);
    expect(candleFetch).not.toHaveBeenCalled();
  });

  it.each([
    ['//@version=6\nindicator("Not a strategy")\nplot(close)', /must declare exactly one strategy/],
    ['//@version=6\nstrategy("Broken")\nif (', /Pine parse failed/],
    [source.replace('strategy.close("Long")', 'strategy.close("Long", invented=3)'), /Pine runtime validation failed/],
    [source.replace('strategy.commission.percent', 'strategy.commission.cash_per_order'), /Only percentage commission is implemented/],
  ])('rejects invalid source before fetching candles', async (pine, message) => {
    files.set(sourcePath, pine);
    const response = await run();
    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(message);
    expect(candleFetch).not.toHaveBeenCalled();
  });

  it('never falls back to a .js-only strategy when its Pine source is missing', async () => {
    files.delete(sourcePath);
    const response = await run({ strategy: 'SimulationFixture.js' });
    expect(response.status).toBe(400);
    expect((await response.json()).error).toContain('SimulationFixture.pine');
    expect(candleFetch).not.toHaveBeenCalled();
  });

  it('keeps manual mode independent from Pine source or symbol metadata', async () => {
    const response = await run({ strategy: undefined, symbol_metadata: undefined });
    const result = await response.json();
    expect(response.status).toBe(200);
    expect(result.candles).toEqual(candles);
    expect(result.trades).toEqual([]);
    expect(result.bars.every((bar: { equity: number }) => bar.equity === 1000)).toBe(true);
    expect(result.simulation).toBeUndefined();
    expect(result.pine_runtime).toEqual({ timeframe: '60', initialCapital: 1000 });
    expect(vi.mocked(readFileSync).mock.calls.some(([path]) => String(path) === sourcePath)).toBe(false);
  });
});

describe('persisted simulator chart metadata', () => {
  it('preserves actual fractional partial-close quantities and net P&L instead of reconstructing risk-sized trades', async () => {
    files.set(sourcePath, source.replace('strategy.close("Long")', 'strategy.close("Long", qty_percent=25)')
      .replace('strategy.entry("Long", strategy.long)', 'strategy.entry("Long", strategy.long)\n    strategy.exit("Protection", "Long", stop=95)'));
    const response = await run();
    expect(response.status).toBe(200);
    const result = await response.json();
    expect(result.trades).toHaveLength(2);
    expect(result.trades.map((trade: { qty: number }) => trade.qty)).toEqual([0.5, 1.5]);
    expect(result.trades.map((trade: { risk_amount: number }) => trade.risk_amount)).toEqual([7.875, 23.625]);
    expect(result.trades.map((trade: { reason: string }) => trade.reason)).toEqual(['Close', 'End of data']);
    const pnl = result.trades.reduce((sum: number, trade: { pnl: number }) => sum + trade.pnl, 0);
    expect(result.summary.pnl).toBeCloseTo(pnl);
    expect(result.bars[result.bars.length - 1].equity).toBeCloseTo(1000 + pnl);
    const saved = await simulator.request('/simulator/save-report', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'partial-close-report', source: 'yahoo', mode: 'bot', symbol: 'FIXTURE',
        strategy: 'SimulationFixture.pine', timeframe: '1H',
        candles: result.candles, trades: result.trades, summary: result.summary,
        pine_runtime: result.pine_runtime, simulation: result.simulation,
      }),
    });
    expect(saved.status).toBe(200);
    const dir = resolve(root, 'logs', 'yahoo', 'backtest', 'partial-close-report', 'FIXTURE');
    const trades = files.get(resolve(dir, 'trades.jsonl'))!.trim().split('\n').map(line => JSON.parse(line));
    expect(trades.map(trade => trade.qty)).toEqual([0.5, 1.5]);
    for (let i = 0; i < trades.length; i++) {
      expect(trades[i].pnl).toBeCloseTo(result.trades[i].pnl);
      expect(trades[i].commission).toBe(result.trades[i].commission);
      expect(trades[i].point_value).toBe(3);
      expect(trades[i].risk_amount).toBe(result.trades[i].risk_amount);
      expect(trades[i].reason).toBe(result.trades[i].reason);
    }
    const summary = JSON.parse(files.get(resolve(dir, 'summary.json'))!);
    expect(summary.metrics.net_pnl).toBeCloseTo(pnl, 1);
    expect(summary.final_equity).toBeCloseTo(1000 + pnl, 1);
  });

  it('saves exact runtime assumptions and monetary trade fields alongside existing reports', async () => {
    const runResponse = await run();
    const result = await runResponse.json();
    const response = await simulator.request('/simulator/save-report', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'source-metadata-test', source: 'yahoo', mode: 'bot', symbol: 'FIXTURE',
        strategy: 'SimulationFixture.pine', timeframe: '1H', count: 3,
        candles: result.candles, trades: result.trades, summary: result.summary,
        pine_runtime: result.pine_runtime, simulation: result.simulation,
      }),
    });
    expect(response.status).toBe(200);
    const dir = resolve(root, 'logs', 'yahoo', 'backtest', 'source-metadata-test');
    const manifest = JSON.parse(files.get(resolve(dir, 'manifest.json'))!);
    const symbolRuntime = JSON.parse(files.get(resolve(dir, 'FIXTURE', 'pine_runtime.json'))!);
    const symbolSummary = JSON.parse(files.get(resolve(dir, 'FIXTURE', 'summary.json'))!);
    const trade = JSON.parse(files.get(resolve(dir, 'FIXTURE', 'trades.jsonl'))!.trim());
    expect(manifest.pine_runtime).toEqual(result.pine_runtime);
    expect(manifest.simulation.source_hash).toBe(result.simulation.source_hash);
    expect(symbolRuntime).toEqual(result.pine_runtime);
    expect(symbolSummary).toMatchObject({ initial_capital: 1000, final_equity: 1044.4, pine_runtime: result.pine_runtime });
    expect(symbolSummary.metrics.net_pnl).toBeCloseTo(44.4);
    expect(trade.qty).toBe(2);
    expect(trade.pnl).toBeCloseTo(44.4);
    expect(trade.commission).toBe(result.trades[0].commission);
  });

  it('rejects inconsistent saved chart capital rather than reconstructing a misleading report', async () => {
    const response = await simulator.request('/simulator/save-report', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: 'bad-metadata-test', summary: {}, capital: 1000, pine_runtime: { initialCapital: 500 },
      }),
    });
    expect(response.status).toBe(400);
    expect((await response.json()).error).toContain('conflicts with the requested simulation capital');
  });
});

describe('fresh per-symbol Cockpit backtest runners', () => {
  it('dispatches the synchronous backtest endpoint through the fresh-source child, preserving its response', async () => {
    files.set(resolve(root, 'scripts', 'pines', 'pine', 'ArpaBox_BoxEngine_Strategy.pine'), source);
    execute.mockImplementation((_node, _args, _options, callback) => {
      callback(null, '[arpabox] runId=source-test platform=tradingview\n', '');
    });
    const request = {
      source: 'yahoo', symbols: ['FIXTURE'], strategy: 'ArpaBox_BoxEngine_Strategy.js', period: '1H', capital: 1000,
      symbol_metadata: { FIXTURE: metadata },
    };
    const response = await backtest.request('/backtest/run', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(request),
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      exit_code: 0, runId: 'source-test', platform: 'tradingview',
      stdout: '[arpabox] runId=source-test platform=tradingview\n', stderr: '',
    });
    const command = execute.mock.calls[0][1] as string[];
    expect(command[3]).toContain('pine-backtest.ts');
    expect(command[3]).not.toContain('.main()');
    expect(JSON.parse(command[4])).toEqual(request);
    expect(candleFetch).not.toHaveBeenCalled();
  });

  it.each(['/backtest/run', '/backtest/run/start'])('rejects missing symbol metadata before spawning %s', async endpoint => {
    files.set(resolve(root, 'scripts', 'pines', 'pine', 'ArpaBox_BoxEngine_Strategy.pine'), source);
    const response = await backtest.request(endpoint, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ source: 'yahoo', symbols: ['FIXTURE'], strategy: 'ArpaBox_BoxEngine_Strategy.pine', period: '1H' }),
    });
    expect(response.status).toBe(400);
    expect((await response.json()).error).toContain('Symbol metadata for FIXTURE');
    expect(execute).not.toHaveBeenCalled();
    expect(spawn).not.toHaveBeenCalled();
    expect(candleFetch).not.toHaveBeenCalled();
  });

  it('executes the child entrypoint with fresh per-symbol runners and persists provenance', async () => {
    vi.stubEnv('ARPABOX_RUN_ID', 'pine-simulation-test');
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    comparison.mockImplementation(async (symbols: string[], _run: PineEngineRunFn, opts: {
      period: string; initialCapital: number; runPineForSymbol: (symbol: string) => PineEngineRunFn;
    }) => {
      expect(opts.period).toBe('OneHour');
      expect(opts.initialCapital).toBe(1000);
      const pnls = symbols.map(symbol => (opts.runPineForSymbol(symbol)(candles).trades[0] as { pnl: number }).pnl);
      expect(pnls[0]).toBeCloseTo(44.4);
      expect(pnls[1]).toBeCloseTo(88.8);
      return 'FIRST | 1\nSECOND | 1';
    });
    try {
      await runPineBacktest({
        source: 'yahoo', symbols: ['FIRST', 'SECOND'], strategy: 'SimulationFixture.js', period: '1H', capital: 1000,
        symbol_metadata: { FIRST: metadata, SECOND: { ...metadata, pointValue: 6 } },
      });
      expect(comparison).toHaveBeenCalledOnce();
      const manifest = JSON.parse(files.get(resolve(root, 'logs', 'tradingview', 'backtest', 'pine-simulation-test', 'manifest.json'))!);
      expect(manifest.mode).toBe('bot');
      expect(manifest.simulation.FIRST.timeframe).toBe('60');
      expect(manifest.simulation.FIRST.source_hash).toMatch(/^[a-f0-9]{64}$/);
      expect(manifest.simulation.SECOND.symbol_metadata.pointValue).toBe(6);
      expect(manifest.pine_runtime_by_symbol.FIRST).toEqual({ ...metadata, timeframe: '60', initialCapital: 1000 });
      expect(JSON.parse(files.get(resolve(root, 'logs', 'tradingview', 'backtest', 'pine-simulation-test', 'SECOND', 'pine_runtime.json'))!))
        .toEqual({ ...metadata, pointValue: 6, timeframe: '60', initialCapital: 1000 });
      expect(candleFetch).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });

  it('preserves runtime monetary P&L including sizing and costs in existing report shapes', async () => {
    const runner = await createPineSimulation({
      strategy: 'SimulationFixture.pine', symbol: 'FIXTURE', period: '1H', capital: 1000, symbol_metadata: metadata,
    });
    const result = runner.runPine(candles);
    const output = resolve(root, 'logs', 'pine-report-test');
    generateReport({
      trades: normalizePineRuntimeTrades(result.trades), equityCurve: result.equityCurve, initialCapital: 1000,
    }, output, 10);
    const summary = JSON.parse(files.get(resolve(output, 'summary.json'))!);
    const trade = JSON.parse(files.get(resolve(output, 'trades.jsonl'))!.trim());
    expect(summary.metrics.netPnl).toBeCloseTo(44.4);
    expect(summary.final_equity).toBeCloseTo(1044.4);
    expect(trade).toMatchObject({ dir: 'LONG', entry: 100.25, exit: 109.75, qty: 2, point_value: 3 });
    expect(trade.risk_amount).toBeUndefined();
    expect(trade.commission).toBe((result.trades[0] as { commission?: number }).commission);
    expect(trade.pnl).toBeCloseTo(44.4);
  });

  it('round-trips reported fees and zero net P&L without recalculating either from prices', () => {
    const output = resolve(root, 'logs', 'fee-roundtrip-test');
    const trades = normalizePineRuntimeTrades([{
      direction: 1, entryPrice: 100, exitPrice: 120, qty: 0.5, pnl: 0, commission: 10,
      point_value: 1, risk_amount: 2.5,
      entryTime: start, exitTime: start + 3600, exitReason: 'Close',
    }]);
    generateReport({ trades, equityCurve: [1000, 1000], initialCapital: 1000 }, output, 10);
    const trade = JSON.parse(files.get(resolve(output, 'trades.jsonl'))!.trim());
    expect(trade).toMatchObject({ qty: 0.5, pnl: 0, commission: 10, point_value: 1, risk_amount: 2.5 });
    expect(JSON.parse(files.get(resolve(output, 'summary.json'))!).metrics.netPnl).toBe(0);
    expect(normalizePineRuntimeTrades([{ direction: 1, entryPrice: 100, exitPrice: 120 }])[0].commission).toBeUndefined();
  });

  it('uses the same source runner for .js compatibility with independent per-symbol metadata', async () => {
    const runners = await preparePineBacktest({
      source: 'yahoo', symbols: ['FIRST', 'SECOND'], strategy: 'SimulationFixture.js', period: '1H', capital: 1000,
      symbol_metadata: { FIRST: metadata, SECOND: { ...metadata, pointValue: 6 } },
    });
    expect((runners.get('FIRST')!.runPine(candles).trades[0] as { pnl: number }).pnl).toBeCloseTo(44.4);
    expect((runners.get('SECOND')!.runPine(candles).trades[0] as { pnl: number }).pnl).toBeCloseTo(88.8);
    expect(candleFetch).not.toHaveBeenCalled();
  });

  it('rejects missing metadata for any selected backtest symbol', async () => {
    await expect(preparePineBacktest({
      source: 'yahoo', symbols: ['FIRST', 'SECOND'], strategy: 'SimulationFixture.pine', period: '1H',
      symbol_metadata: { FIRST: metadata },
    })).rejects.toThrow('Symbol metadata for SECOND');
  });

  it('rejects a date range that a platform adapter would otherwise silently ignore', async () => {
    await expect(preparePineBacktest({
      source: 'mt5', symbols: ['FIRST'], range_mode: 'dates',
    })).rejects.toThrow('candle count ranges only');
  });
});
