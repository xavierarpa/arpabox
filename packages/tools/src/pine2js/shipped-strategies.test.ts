import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { extractSettings, parseWithErrors, tokenize, type VarDecl, type FuncDef } from '../pine-lib/index.js';
import { generate } from './codegen-js.js';
import { inspectPineRuntime } from './runtime-support.js';
import { collectCalls, callName } from './autonomous.js';

const root = resolve(process.cwd(), '..', '..');
const runtime = await import(/* @vite-ignore */ pathToFileURL(resolve(root, 'pine-runtime.ts')).href);
const sourceFor = (name: string) => readFileSync(resolve(root, 'scripts', 'pines', 'pine', name), 'utf-8');
const boxSource = sourceFor('ArpaBox_BoxEngine_Strategy.pine');
const mainSource = sourceFor('ArpaBox_Strategy.pine');

function compile(source: string) {
  const parsed = parseWithErrors(tokenize(source));
  expect(parsed.errors).toEqual([]);
  const settings = extractSettings(parsed.program);
  const module = { exports: {} as { pineMain: (rt: any) => void; PINE_STRATEGY: Record<string, unknown> } };
  new Function('require', 'module', generate(parsed.program, settings as unknown as Record<string, unknown>))(() => runtime, module);
  return { ...module.exports, settings, program: parsed.program };
}

function candles(count = 2000) {
  return Array.from({ length: count }, (_, index) => {
    const center = 100 + 20 * Math.sin(index / 17) + 5 * Math.sin(index / 3);
    return { time: Date.UTC(2026, 0, 5) + index * 60_000, open: center - 0.3,
      high: center + 1, low: center - 1, close: center + 0.3, volume: 100 };
  });
}

function traceMergedSource(overrides: Record<string, unknown> = {}) {
  const compiled = compile(mainSource);
  for (const input of compiled.settings.inputs) {
    if (Object.hasOwn(overrides, input.var)) input.value = overrides[input.var];
  }
  const rt = new runtime.PineRuntime(compiled.settings, {
    strategyMode: false, initialCapital: 10_000, minTick: 0.01, pointValue: 1, timeframe: '1', timezone: 'UTC',
  });
  const entries: Array<{ id: string; bar: number; qty: unknown; limit: unknown;
    signalEntry: number; signalStop: number; previouslyPending: boolean }> = [];
  let previouslyPending = false;
  // Trace generated source intents only; pending/global orders are not simulated or certified.
  rt.strategy.entry = (id: string, _direction: unknown, qty: unknown, limit: unknown) => {
    entries.push({ id, bar: rt.barIndex, qty, limit, signalEntry: rt.state.sig_entry,
      signalStop: rt.state.sig_sl, previouslyPending });
  };
  rt.strategy.exit = () => {};
  const history = candles();
  rt.lastBarIndex = history.length - 1;
  for (const candle of history) {
    // Bearish bodies exercise the initial downward box's rejection rule.
    [candle.open, candle.close] = [candle.close, candle.open];
    previouslyPending = Boolean(rt.state.sig_pendingA || rt.state.sig_pendingB);
    rt.feedCandle(candle);
    compiled.pineMain(rt);
  }
  return { entries, rt };
}

function runBox(overrides: Record<string, unknown> = {}, hitFirstStopOnFill = false) {
  const compiled = compile(boxSource);
  expect(inspectPineRuntime(compiled.program)).toEqual([]);
  for (const input of compiled.settings.inputs) {
    if (Object.hasOwn(overrides, input.var)) input.value = overrides[input.var];
  }
  const rt = new runtime.PineRuntime(compiled.settings, {
    strategyMode: true, initialCapital: 10_000, minTick: 0.01, pointValue: 1, timeframe: '1',
  });
  const entries: Array<{ id: string; bar: number; direction: number; boxStop: number }> = [];
  const exits: Array<{ id: string; fromEntry: unknown; bar: number; stop: unknown }> = [];
  const delayedStops: string[] = [];
  let maximumOpenTrades = 0;
  const entry = rt.strategy.entry.bind(rt.strategy);
  rt.strategy.entry = (id: string, ...args: unknown[]) => {
    const direction = Number(args[0]);
    entries.push({ id, bar: rt.barIndex, direction, boxStop: direction > 0 ? rt.state.bx_bottom : rt.state.bx_top });
    entry(id, ...args);
  };
  const exit = rt.strategy.exit.bind(rt.strategy);
  rt.strategy.exit = (id: string, ...args: unknown[]) => {
    exits.push({ id, fromEntry: args[0], bar: rt.barIndex, stop: args[6] });
    exit(id, ...args);
  };
  const history = candles();
  rt.lastBarIndex = history.length - 1;
  for (const [index, candle] of history.entries()) {
    if (hitFirstStopOnFill && entries.length && index === entries[0].bar + 1) {
      if (entries[0].direction > 0) candle.low = Math.min(candle.low, entries[0].boxStop - 1);
      else candle.high = Math.max(candle.high, entries[0].boxStop + 1);
    }
    rt.strategy.processBar(index, candle.time, candle.open, candle.high, candle.low, candle.close);
    rt.feedCandle(candle);
    const before = rt.strategy.getState();
    for (const [id, position] of Object.entries(before.openPositions) as Array<[string, { entryBar: number }]>) {
      if (position.entryBar === index && !Object.hasOwn(before.stops, id)) delayedStops.push(id);
    }
    compiled.pineMain(rt);
    maximumOpenTrades = Math.max(maximumOpenTrades, Number(rt.strategy.opentrades));
  }
  return { rt, entries, exits, delayedStops, maximumOpenTrades, options: compiled.PINE_STRATEGY };
}

describe('shipped Pine programs', () => {
  it('executes the real BoxEngine code through entries, fills, history-dependent exits and pyramiding', () => {
    const result = runBox();
    expect(result.entries.length).toBe(17);
    expect(new Set(result.entries.map(entry => entry.id)).size).toBe(result.entries.length);
    expect(result.rt.strategy.closedTrades.length).toBe(15);
    expect(result.maximumOpenTrades).toBeGreaterThan(1);
    expect(result.options).toMatchObject({ pyramiding: 100, default_qty_type: 'percent_of_equity',
      default_qty_value: 10, commission_type: 'percent', commission_value: 0.05, slippage: 2 });
    const first = result.rt.strategy.closedTrades[0];
    expect(first.id).toBe('Short 1');
    expect(first.entryBar).toBe(result.entries[0].bar + 1);
    expect(first.qty * first.entryPrice).toBeCloseTo(1000, 8);
    expect(first.exitReason).toBe('TP hit');
    expect(first.pnl).toBeLessThan((first.entryPrice - first.exitPrice) * first.qty);
    expect(result.rt.state.bx_tradeSeq).toBe(result.entries.length);
  });

  it('protects every real dynamic entry on its signal bar at the box extreme', () => {
    const result = runBox();
    expect(result.delayedStops).toEqual([]);
    for (const entry of result.entries) {
      expect(Number.isFinite(entry.boxStop) && entry.boxStop > 0).toBe(true);
      expect(result.exits).toContainEqual({ id: `${entry.id} Exit`, fromEntry: entry.id, bar: entry.bar, stop: entry.boxStop });
    }
    expect(result.rt.strategy.closedTrades.every((trade: { originalSl: number }) => trade.originalSl > 0)).toBe(true);
  });

  it('preserves the original geometric signal bars and dynamic entry IDs', () => {
    expect(runBox().entries.map(({ bar, id }) => [bar, id])).toEqual([
      [120, 'Short 1'], [137, 'Short 2'], [215, 'Short 3'], [233, 'Short 4'],
      [345, 'Short 5'], [489, 'Long 6'], [506, 'Long 7'], [649, 'Short 8'],
      [696, 'Long 9'], [714, 'Long 10'], [730, 'Long 11'], [809, 'Long 12'],
      [856, 'Short 13'], [874, 'Short 14'], [986, 'Short 15'],
      [1450, 'Long 16'], [1467, 'Long 17'],
    ]);
  });

  it('executes the initial source stop during the fill bar, before later management can run', () => {
    const result = runBox({}, true);
    const entry = result.entries[0];
    const trade = result.rt.strategy.closedTrades.find((item: { id: string }) => item.id === entry.id);
    expect(trade).toMatchObject({ entryBar: entry.bar + 1, exitBar: entry.bar + 1,
      originalSl: entry.boxStop, exitReason: 'SL hit' });
    expect(result.delayedStops).toEqual([]);
  });

  it('rejects the removed No SL choice before any source orders execute', () => {
    expect(() => runBox({ i_slMode: 'No SL' })).toThrow('Invalid value for input "SL Mode": No SL');
  });

  it('preserves later bar-stop/trailing and TP-partial management after initial protection', () => {
    const result = runBox({ i_slMode: 'SL By Bar', i_trailEnabled: true, i_trailDelay: 1, i_tpPartial: true });
    expect(result.entries.length).toBeGreaterThan(0);
    expect(result.rt.strategy.closedTrades.length).toBeGreaterThan(0);
    expect(result.rt.strategy.closedTrades.every((trade: { qty: number; pnl: number }) =>
      Number.isFinite(trade.qty) && trade.qty > 0 && Number.isFinite(trade.pnl))).toBe(true);
    expect(result.delayedStops).toEqual([]);
    expect(sourceFor('ArpaBox_BoxEngine_Strategy.pine')).toBe(boxSource);
  });

  it('repairs merged-source argument and declaration errors without certifying unsupported order modes', () => {
    const ast = parseWithErrors(tokenize(mainSource)).program;
    const issues = inspectPineRuntime(ast);
    expect(issues.some(issue => /xc_qty|before its declaration/.test(issue.message))).toBe(false);
    expect(issues.filter(issue => issue.message.includes('strategy.entry limit='))).toHaveLength(6);
    expect(issues.filter(issue => issue.message.includes('Global exit reservation'))).toHaveLength(4);
    const entries = collectCalls(ast).filter(call => callName(call) === 'strategy.entry');
    expect(entries).toHaveLength(10);
    expect(entries.every(call => call.kwargs.qty && !call.kwargs.xc_qty)).toBe(true);
    expect(sourceFor('ArpaBox_Strategy.pine')).toBe(mainSource);
  });

  it('preserves merged-source formulas, initializers and executable statement order', () => {
    const { program } = compile(mainSource);
    const persistent = program.statements.filter(node => node.kind === 'VarDecl' && (node as VarDecl).isVar) as VarDecl[];
    const functions = program.statements.filter(node => node.kind === 'FuncDef') as FuncDef[];
    const execution = program.statements.filter(node => !(node.kind === 'VarDecl' && (node as VarDecl).isVar) && node.kind !== 'FuncDef');
    persistent.sort((a, b) => a.name.localeCompare(b.name));
    functions.sort((a, b) => a.name.localeCompare(b.name));
    const canonical = JSON.stringify({ version: program.version, persistent, functions, execution }, (key, value) => {
      if (key === 'line' || key === 'col') return undefined;
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)));
      }
      return value;
    });
    // Baseline captured before repair, normalizing only the approved xc_qty -> qty argument correction.
    expect(createHash('sha256').update(canonical).digest('hex')).toBe('fc8a5ca5bebb146cc2b37cef643c357be3286bc845b550813f47536906fb5839');
  });

  it('emits corrected market quantities from previously pending real-source signals', () => {
    const { entries } = traceMergedSource();
    expect(entries.length).toBeGreaterThan(0);
    for (const entry of entries) {
      expect(entry.id).toBe('SigA');
      expect(entry.previouslyPending).toBe(true);
      expect(entry.qty).toBeCloseTo(100 / Math.abs(entry.signalEntry - entry.signalStop));
      expect(entry.limit).toBeUndefined();
    }
  });

  it('retains the three equal-quantity Fibonacci limit intents without simulating their fills', () => {
    const { entries } = traceMergedSource({ i_fragmented: true });
    const first = entries.slice(0, 3);
    expect(first.map(entry => entry.id)).toEqual(['SigA_50', 'SigA_618', 'SigA_764']);
    expect(new Set(first.map(entry => entry.bar)).size).toBe(1);
    for (const entry of first) {
      expect(entry.qty).toBeCloseTo(100 / Math.abs(entry.signalEntry - entry.signalStop) / 3);
      expect(typeof entry.limit).toBe('number');
      expect(entry.previouslyPending).toBe(true);
    }
    expect(new Set(first.map(entry => entry.limit)).size).toBe(3);
  });

  it('honors the original last-bar history limit and advances it for subsequent closed candles', () => {
    const result = runBox({ i_bxBarLimit: 400 });
    expect(result.entries.length).toBeGreaterThan(0);
    expect(result.entries.every(entry => entry.bar >= 1599)).toBe(true);
    expect(result.rt.lastBarIndex).toBe(1999);
    result.rt.feedCandle(candles(2001)[2000]);
    expect(result.rt.lastBarIndex).toBe(2000);
    expect(result.rt.barstate.islast).toBe(true);
  });
});

describe('v5 behavior required by the original sources', () => {
  it('rejects a user-function call before its declaration', () => {
    const { program } = compile('//@version=5\nstrategy("Declaration order")\nvalue = helper(close)\nhelper(x) => x + 1\n');
    expect(inspectPineRuntime(program).some(issue => issue.message.includes('Pine function helper is called before'))).toBe(true);
  });

  it('normalizes numeric math inputs and propagates missing series values', () => {
    const series = new runtime.Series();
    expect(runtime.pineMath.abs(series)).toBeNull();
    expect(runtime.pineMath.max(series, 2)).toBeNull();
    series.push(-3);
    expect(runtime.pineMath.abs(series)).toBe(3);
    expect(runtime.pineMath.max(series, [1, 2])).toBe(2);
    expect(runtime.pineMath.min(series, [5, 6])).toBe(-3);
    expect(runtime.pineMath.min(NaN, series)).toBeNull();
  });

  it('preserves bool-na, v5 eager logical evaluation, scalar math and constant integer division', () => {
    const { pineMain } = compile(`//@version=5
strategy("Semantics")
var bool missing = na
negated = not missing
comparison = close[1] > close
enabled = true or comparison
disabled = false and comparison
constant = 5 / 2
fractional = 5.0 / 2
inputValue = input.int(2, "Divisor")
inputDivision = 5 / inputValue
remainder = -1 % 100
minimum = math.min(open, close)
unknownMinimum = math.min(na, close)
`);
    const rt = new runtime.PineRuntime();
    rt.feedCandle(candles(1)[0]);
    pineMain(rt);
    expect(rt.state).toMatchObject({ missing: null, negated: null, comparison: null,
      enabled: true, disabled: false, constant: 2, fractional: 2.5, inputDivision: 2.5,
      remainder: 99, minimum: 99.7, unknownMinimum: null });
  });

  it('keeps derived variable, bar-index and broker-state history separate from current values', () => {
    const { pineMain } = compile(`//@version=5
strategy("History")
var float level = na
level := low
previous = level[1]
previousBar = bar_index[1]
previousCount = strategy.opentrades[1]
currentCount = strategy.opentrades
`);
    const rt = new runtime.PineRuntime(undefined, { strategyMode: true });
    rt.feedCandle(candles(1)[0]); pineMain(rt);
    expect(rt.state.previous).toBeNull();
    rt.strategy.entry('First', 1);
    rt.strategy.processBar(1, 1, 100, 110, 95, 105);
    rt.feedCandle({ ...candles(1)[0], low: 95 }); pineMain(rt);
    expect(rt.state).toMatchObject({ level: 95, previous: 99, previousBar: 0, previousCount: 0, currentCount: 1 });
    rt.strategy.close('First');
    rt.strategy.processBar(2, 2, 101, 110, 95, 105);
    expect(rt.state.currentCount).toBe(1);
  });

  it('snapshots broker trade counters whose numeric conversion is defined on a prototype', () => {
    class BrokerTradeCounter {
      count = 0;
      valueOf(): number { return this.count; }
    }
    const counter = new BrokerTradeCounter();
    const { pineMain } = compile(`//@version=5
strategy("Broker history")
flat = strategy.opentrades == 0
previousCount = strategy.opentrades[1]
currentCount = strategy.opentrades
`);
    const rt = new runtime.PineRuntime();
    Object.defineProperty(rt.strategy, 'opentrades', { get: () => counter });
    rt.feedCandle(candles(1)[0]); pineMain(rt);
    expect(rt.state).toMatchObject({ flat: true, currentCount: 0 });
    counter.count = 1;
    rt.feedCandle(candles(2)[1]); pineMain(rt);
    expect(rt.state).toMatchObject({ flat: false, previousCount: 0, currentCount: 1 });
  });

  it('evaluates London/New York sessions and daily boundaries in UTC', () => {
    const { pineMain } = compile(`//@version=5
strategy("Sessions")
sessionInput = input.session("0900-1000", "London")
london = time(timeframe.period, sessionInput, "UTC")
newYork = time(timeframe.period, "1530-1630", "UTC")
daily = time("D")
newDay = ta.change(time("D"))
`);
    const rt = new runtime.PineRuntime(undefined, { timeframe: '1', timezone: 'UTC' });
    const sample = (hour: number, minute: number, day = 5) => {
      rt.feedCandle({ ...candles(1)[0], time: Date.UTC(2026, 0, day, hour, minute) }); pineMain(rt);
      return { ...rt.state };
    };
    expect(sample(8, 59).london).toBeNull();
    expect(sample(9, 0).london).toBe(Date.UTC(2026, 0, 5, 9));
    expect(sample(10, 0).london).toBeNull();
    expect(sample(15, 29).newYork).toBeNull();
    expect(sample(15, 30).newYork).toBe(Date.UTC(2026, 0, 5, 15, 30));
    expect(sample(16, 30).newYork).toBeNull();
    expect(sample(0, 0, 6).newDay).toBe(86_400_000);
  });

  it('isolates symbol and timeframe metadata across interleaved runtime evaluations', () => {
    const { pineMain } = compile(`//@version=5
strategy("Isolated contexts")
tick = syminfo.mintick
pointValue = syminfo.pointvalue
frame = timeframe.period
sessionBar = time(timeframe.period, "0900-1000", "UTC")
first = barstate.isfirst
`);
    const fast = new runtime.PineRuntime(undefined, { minTick: 0.01, pointValue: 1, timeframe: '5', timezone: 'UTC' });
    const slow = new runtime.PineRuntime(undefined, { minTick: 0.25, pointValue: 50, timeframe: '15', timezone: 'UTC' });
    const candle = { ...candles(1)[0], time: Date.UTC(2026, 0, 5, 9, 7) };
    fast.feedCandle(candle);
    slow.feedCandle(candle);
    pineMain(slow);
    pineMain(fast);
    expect(fast.state).toMatchObject({ tick: 0.01, pointValue: 1, frame: '5', sessionBar: Date.UTC(2026, 0, 5, 9, 5), first: true });
    expect(slow.state).toMatchObject({ tick: 0.25, pointValue: 50, frame: '15', sessionBar: Date.UTC(2026, 0, 5, 9), first: true });
    fast.feedCandle({ ...candle, time: candle.time + 300_000 });
    pineMain(fast);
    pineMain(slow);
    expect(fast.state.first).toBe(false);
    expect(slow.state.first).toBe(true);
    expect(slow.state.frame).toBe('15');
  });

  it('does not inherit legacy global bar state from a previous completed simulation', () => {
    const { pineMain } = compile('//@version=5\nstrategy("Replay isolation")\nhistorical = barstate.ishistory\nfirst = barstate.isfirst\n');
    const first = new runtime.PineRuntime();
    first.run(candles(2), pineMain);
    const second = new runtime.PineRuntime();
    second.run(candles(1), pineMain);
    expect(first.state.historical).toBe(true);
    expect(second.state).toMatchObject({ historical: true, first: true });
  });

  it('partially closes the remaining quantity repeatedly and maintains closed-trade namespace history', () => {
    const strategy = new runtime.Strategy(10_000, true);
    strategy.entry('First', 1, 100);
    strategy.processBar(1, 1, 100, 105, 95, 100);
    strategy.close('First', undefined, undefined, 50);
    strategy.processBar(2, 2, 110, 115, 105, 110);
    expect(strategy.position_size).toBe(50);
    strategy.close('First', undefined, undefined, 50);
    strategy.processBar(3, 3, 120, 125, 115, 120);
    expect(strategy.position_size).toBe(25);
    expect(Number(strategy.closedtrades)).toBe(2);
    expect(strategy.closedtrades.size(0)).toBe(50);
    expect(strategy.closedtrades.size(1)).toBe(25);
    expect(strategy.closedtrades.exit_price(1)).toBe(120);
  });

  it('snapshots scalar array elements and evaluates v5 logical calls eagerly', () => {
    const source = `//@version=5
strategy("Snapshots")
var array<float> values = array.new_float()
record() =>
    array.push(values, high)
    true
condition = true or record()
count = array.size(values)
`;
    const { pineMain } = compile(source);
    const rt = new runtime.PineRuntime();
    rt.feedCandle(candles(1)[0]); pineMain(rt);
    rt.feedCandle({ ...candles(1)[0], high: 500 });
    expect(rt.state.values).toEqual([101]);
    expect(rt.state.count).toBe(1);
    const modern = compile(source.replace('version=5', 'version=6'));
    const modernRuntime = new runtime.PineRuntime();
    modernRuntime.feedCandle(candles(1)[0]); modern.pineMain(modernRuntime);
    expect(modernRuntime.state.count).toBe(0);
  });

  it('preserves fractional division for reassigned integers in v5', () => {
    const { pineMain } = compile('//@version=5\nstrategy("Division")\nvalue = 5\nvalue := 7\nresult = value / 2\n');
    const rt = new runtime.PineRuntime();
    rt.feedCandle(candles(1)[0]); pineMain(rt);
    expect(rt.state.result).toBe(3.5);
  });

  it('uses the nearest-extreme OHLC path when SL and TP both occur and applies adverse stop slippage', () => {
    const strategy = new runtime.Strategy(10_000, true);
    strategy.entry('Long', 1, 1);
    strategy.exit('Exit', 'Long', undefined, undefined, undefined, 105, undefined, 95);
    strategy.processBar(1, 1, 100, 106, 90, 100);
    expect(strategy.closedTrades[0]).toMatchObject({ exitReason: 'TP hit', exitPrice: 105 });

    const slipped = new runtime.Strategy(10_000, true, 1, 0.01);
    slipped.configure({ slippage: 2, commission_type: 'percent', commission_value: 0.05 });
    slipped.entry('Long', 1, 1);
    slipped.exit('Exit', 'Long', undefined, undefined, undefined, undefined, undefined, 95);
    slipped.processBar(1, 1, 100, 101, 99, 100);
    slipped.processBar(2, 2, 94, 96, 93, 95);
    expect(slipped.closedTrades[0].entryPrice).toBeCloseTo(100.02);
    expect(slipped.closedTrades[0].exitPrice).toBeCloseTo(93.98);
    expect(slipped.closedTrades[0].pnl).toBeCloseTo(-6.137);
    expect(slipped.equity).toBeCloseTo(9993.863);
  });

  it('rejects invalid numeric strategy properties before processing orders', () => {
    for (const options of [
      { pyramiding: -1 }, { pyramiding: 1.5 }, { slippage: 0.5 },
      { slippage: Infinity }, { commission_value: NaN }, { default_qty_value: -10 },
    ]) {
      const strategy = new runtime.Strategy(10_000, true, 1, 0.01);
      expect(() => strategy.configure(options)).toThrow(/Invalid strategy setting|must be integers/);
      expect(Number(strategy.opentrades)).toBe(0);
    }
  });

  it('sizes pyramided market entries without looking ahead to the fill-bar close', () => {
    const strategy = new runtime.Strategy(10_000, true);
    strategy.configure({ pyramiding: 2, default_qty_type: 'percent_of_equity', default_qty_value: 10 });
    strategy.entry('First', 1);
    strategy.processBar(1, 1, 100, 105, 95, 100);
    strategy.entry('Second', 1);
    strategy.processBar(2, 2, 100, 160, 95, 150);
    expect(strategy.getState().openPositions.Second.qty).toBe(10);
    expect(strategy.equity).toBe(11_000);
    expect(strategy.equityCurve.at(-1)).toBe(11_000);
  });

  it('fails closed for unimplemented competing exits and duplicate same-bar close requests', () => {
    const strategy = new runtime.Strategy(10_000, true);
    strategy.entry('Long', 1, 100);
    strategy.processBar(1, 1, 100, 105, 95, 100);
    strategy.exit('First', 'Long', undefined, undefined, undefined, undefined, undefined, 90);
    expect(() => strategy.exit('Second', 'Long', undefined, undefined, undefined, undefined, undefined, 95))
      .toThrow(/Multiple exit IDs/);
    strategy.close('Long', undefined, undefined, 50);
    expect(() => strategy.close('Long', undefined, undefined, 50)).toThrow(/Multiple close requests/);
    strategy.processBar(2, 2, 110, 115, 105, 110);
    expect(strategy.position_size).toBe(50);
  });

  it('does not certify unsupported global exit reservations', () => {
    const ast = parseWithErrors(tokenize('//@version=5\nstrategy("Global")\nstrategy.entry("Long", strategy.long)\nstrategy.exit("All", stop=90)\n')).program;
    expect(inspectPineRuntime(ast).some(issue => issue.message.includes('Global exit reservation'))).toBe(true);
  });
});
