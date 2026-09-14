import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, it, expect, vi } from 'vitest';
import { parseWithErrors, tokenize, extractSettings } from '../pine-lib/index.js';
import { generate } from './codegen-js.js';
import { inspectAutonomousStrategy } from './autonomous.js';

function program(body: string, declaration = 'strategy("Test")') {
  const parsed = parseWithErrors(tokenize(`//@version=6\n${declaration}\n${body}\n`));
  expect(parsed.errors).toEqual([]);
  return parsed.program;
}

describe('autonomous execution subset', () => {
  it('accepts the implemented v5 comparison and negation semantics', () => {
    const ast = parseWithErrors(tokenize('//@version=5\nstrategy("Legacy")\nsignal = not (close[1] > close)\n')).program;
    expect(inspectAutonomousStrategy(ast)).toEqual([]);
  });
  it('accepts scalar OHLCV, raw history, inputs, conditions and protected market entries', () => {
    const ast = program(`enabled = input.bool(true, "Enabled")
var float stopPrice = na
if enabled and close > close[1]
    stopPrice := low
    strategy.entry("Long", strategy.long)
    strategy.exit("Exit", from_entry="Long", stop=stopPrice)`);
    expect(inspectAutonomousStrategy(ast)).toEqual([]);
  });

  it('permits only history guaranteed by the minimum broker warmup', () => {
    expect(inspectAutonomousStrategy(program('previous = close[999]'))).toEqual([]);
  });

  it.each([
    ['strategy.entry("Long", strategy.long, stop=100)', 'entry trigger'],
    ['strategy.entry("Long", strategy.long, limit=100)', 'limit='],
    ['strategy.entry("Long", strategy.long, qty=1)', 'qty='],
    ['strategy.entry("Long", strategy.long, xc_qty=2)', 'xc_qty'],
    ['strategy.entry("Long", strategy.long, 1, qty=2)', 'duplicate'],
    ['strategy.entry("Long", strategy.long, when=false)', 'when'],
    ['value = strategy.entry("Long", strategy.long)', 'standalone'],
    ['strategy.exit("Exit", stop=95)', 'from_entry'],
    ['strategy.exit("Exit", from_entry="Long", stop=95, qty_percent=50)', 'qty_percent'],
    ['strategy.exit("Exit", from_entry="Long", trail_offset=3)', 'trail_offset'],
    ['strategy.close("Long", qty_percent=50)', 'qty_percent'],
    ['value = request.security("TEST", "D", close)', 'request.security'],
    ['value = time("D")', 'time'],
    ['value = strategy.position_size', 'strategy.position_size'],
    ['value = strategy.equity', 'strategy.equity'],
    ['value = barstate.isconfirmed', 'barstate.isconfirmed'],
    ['value = ta.sma(close - open, 20)', 'ta.sma'],
    ['value = close\nprevious = value[1]', 'History'],
    ['value = close[1000]', 'warmup'],
    ['helper(x) => x + 1', 'FuncDef'],
    ['if close > open\n    var float stopPrice = low', 'Persistent'],
    ['varip int ticks = 0', 'varip'],
    ['value = nonexistent', 'undefined'],
    ['first = input.int(1, "Length")\nsecond = input.int(2, "Length")', 'Duplicate input'],
    ['if close\n    strategy.entry("Long", strategy.long)', 'boolean expression'],
    ['signal = not close', 'boolean operand'],
    ['signal = na(true)', 'argument type'],
    ['signal = input.bool(1)', 'default type'],
    ['var bool signal = na', 'variable type'],
    ['signal = true\nsignal := 1', 'reassignment type'],
    ['strategy.exit("Exit", from_entry="Long", stop=false)', 'numeric'],
    ['var float stopPrice = na\nstopPrice += 1', 'Compound assignments'],
    ['strategy.entry("First", strategy.long)\nstrategy.entry("Second", strategy.long)', 'pyramiding'],
    ['strategy.entry("Long", close > open ? strategy.long : strategy.short)', 'fixed'],
    ['strategy.entry("Entry", strategy.long)\nstrategy.entry("Entry", strategy.short)', 'reversal'],
    ['strategy.exit("First", from_entry="Long", stop=90)\nstrategy.exit("Second", from_entry="Long", stop=95)', 'reservations'],
  ])('rejects unsupported behavior: %s', (body, message) => {
    expect(inspectAutonomousStrategy(program(body)).some(issue => issue.message.includes(message))).toBe(true);
  });

  it.each(['pyramiding=3', 'calc_on_every_tick=true', 'process_orders_on_close=true', 'default_qty_value=10'])(
    'rejects ignored execution settings: %s', setting => {
      expect(inspectAutonomousStrategy(program('', `strategy("Test", ${setting})`)).length).toBeGreaterThan(0);
    },
  );

  it.each([
    'strategy.exit("Exit", from_entry="Long", stop=na, stop=95)',
    'strategy.entry(id="Long", strategy.long)',
  ])('rejects unsupported argument syntax instead of silently reordering/overwriting it: %s', call => {
    expect(parseWithErrors(tokenize(`//@version=6\nstrategy("Test")\n${call}\n`)).errors.length).toBeGreaterThan(0);
  });
});

describe('generated Pine execution against the actual runtime', async () => {
  const runtime = await import(/* @vite-ignore */ pathToFileURL(resolve(process.cwd(), '..', '..', 'pine-runtime.ts')).href);
  const evaluate = (body: string) => {
    const ast = program(body);
    const code = generate(ast);
    const module = { exports: {} as { pineMain: (rt: unknown) => void } };
    new Function('require', 'module', code)(() => runtime, module);
    const rt = new runtime.PineRuntime();
    rt.feedCandle({ time: 1, open: 100, high: 110, low: 90, close: 100 });
    return { rt, main: module.exports.pineMain };
  };

  it('compares scalar bar values instead of Series object identities', () => {
    const { rt, main } = evaluate(`equal = close == open
different = close != open
missing = na == na
missingDifferent = na != 10`);
    main(rt);
    expect(rt.state).toMatchObject({ equal: true, different: false, missing: false, missingDifferent: false });
  });

  it('dereferences entry/exit prices and ternary/nz snapshots', () => {
    const { rt, main } = evaluate(`snapshot = true ? low : high
previous = nz(close[1], close)
strategy.entry("Long", strategy.long, limit=close)
strategy.exit("Exit", from_entry="Long", stop=low, limit=high)`);
    rt.strategy.entry = vi.fn();
    rt.strategy.exit = vi.fn();
    main(rt);
    expect(rt.strategy.entry.mock.calls[0][3]).toBe(100);
    expect(rt.strategy.exit.mock.calls[0][7]).toBe(90);
    expect(rt.strategy.exit.mock.calls[0][5]).toBe(110);
    rt.feedCandle({ time: 2, open: 120, high: 130, low: 115, close: 125 });
    expect(rt.state.snapshot).toBe(90);
    expect(rt.state.previous).toBe(100);
  });

  it('preserves strategy.close named argument positions', () => {
    const { rt, main } = evaluate('strategy.close("Long", qty_percent=25, comment="Partial")');
    rt.strategy.close = vi.fn();
    main(rt);
    expect(rt.strategy.close).toHaveBeenCalledWith('Long', 'Partial', undefined, 25);
  });

  it('extracts named input defaults without replacing them with null', () => {
    expect(extractSettings(program('enabled = input.bool(defval=true, title="Enabled")')).inputs[0].value).toBe(true);
  });

  it('initializes persistent Pine names that also exist on Object.prototype', () => {
    const { rt, main } = evaluate('var float constructor = 10\nconstructor := constructor + 1');
    main(rt);
    main(rt);
    expect(rt.state.constructor).toBe(12);
  });

  it('never converts an unsupported stop-entry into an unprotected market fill', () => {
    const strategy = new runtime.Strategy(10_000, true);
    expect(() => strategy.entry('Long', 1, 1, null, 110)).toThrow('entry trigger');
    strategy.processBar(1, 1, 100, 105, 95, 100);
    expect(strategy.position_size).toBe(0);
    expect(strategy.getState().stops).toEqual({});
  });

  it('matches explicit exits to their entry and uses actual gap prices', () => {
    const strategy = new runtime.Strategy(10_000, true);
    strategy.entry('Long', 1, 1);
    strategy.exit('Protection', 'Long', undefined, undefined, undefined, 120, undefined, 95);
    strategy.processBar(1, 1, 100, 105, 98, 104);
    expect(strategy.position_size).toBe(1);
    strategy.processBar(2, 2, 90, 92, 85, 91);
    expect(strategy.closedTrades[0]).toMatchObject({ entryPrice: 100, exitPrice: 90, originalSl: 95, pnl: -10 });
  });

  it('rejects unsupported partial exits and invalid partial-close percentages', () => {
    const strategy = new runtime.Strategy(10_000, true);
    expect(() => strategy.exit('Partial', 'Long', undefined, 50, undefined, undefined, undefined, 95)).toThrow('Partial');
    expect(() => strategy.close('Long', undefined, undefined, 101)).toThrow('Invalid');
  });

  it('fills a buy limit at a better opening price after a gap', () => {
    const strategy = new runtime.Strategy(10_000, true);
    strategy.entry('Long', 1, 1, 100);
    strategy.processBar(1, 1, 90, 95, 85, 93);
    expect(strategy.opentrades.entry_price(0)).toBe(90);
  });
});
