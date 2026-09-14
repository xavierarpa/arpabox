import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, it, expect, beforeEach, vi } from 'vitest';

const { files, root } = vi.hoisted(() => ({
  files: new Map<string, string>(),
  root: process.cwd(),
}));

vi.mock('../config.js', () => ({
  getSettings: () => ({ workspaceRoot: resolve(root, '..', '..') }),
}));
vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>();
  return {
    ...actual,
    existsSync: vi.fn(actual.existsSync),
    readFileSync: vi.fn((path: Parameters<typeof actual.readFileSync>[0], ...args: unknown[]) => {
      if (files.has(String(path))) return files.get(String(path));
      return (actual.readFileSync as (...args: unknown[]) => unknown)(path, ...args);
    }),
    realpathSync: (path: string) => files.has(String(path)) ? String(path) : actual.realpathSync(path),
  };
});

import { existsSync, readFileSync } from 'node:fs';
import { loadStrategyModule, loadPineSimulationModule, preflightStopLoss, preflightAutonomousStrategy } from './strategy-loader.js';

const workspace = resolve(root, '..', '..');
const pinePath = resolve(workspace, 'scripts', 'pines', 'pine', 'LoaderFixture.pine');
const jsPath = resolve(workspace, 'scripts', 'pines', 'js', 'LoaderFixture.js');
const source = (body: string): string => `//@version=6\nstrategy("Loader fixture")\n${body}\n`;
const protectedSource = source('if close > open\n    strategy.entry("Long", strategy.long)\n    strategy.exit("Protection", from_entry="Long", stop=low)');

beforeEach(() => {
  files.clear();
  files.set(pinePath, protectedSource);
  vi.mocked(readFileSync).mockClear();
  vi.mocked(existsSync).mockClear();
});

describe('Pine stop-loss source inspection', () => {
  it.each([
    'strategy.entry("Long", strategy.long, stop=95)',
    'strategy.entry("Long", strategy.long, 1, na, 95)',
  ])('never treats an entry stop trigger as protection: %s', (entry) => {
    files.set(pinePath, source(entry));
    const result = preflightStopLoss(pinePath);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain('entry trigger');
  });

  it('preserves literal IDs and nested call arguments', () => {
    files.set(pinePath, source(`strategy.entry("Long // 1", strategy.long)
strategy.exit("Exit", stop=math.min(low, nz(close[1], low)), from_entry="Long // 1")`));
    expect(preflightStopLoss(pinePath)).toEqual({
      ok: true, entries: [{ id: 'Long // 1', line: 3, protectedBy: 'paired-exit' }],
    });
  });

  it('supports a positional from_entry and eighth-position exit stop', () => {
    files.set(pinePath, source(`strategy.entry('Long', strategy.long)
strategy.exit('Exit', 'Long', na, na, na, na, na, low)`));
    expect(preflightStopLoss(pinePath).ok).toBe(true);
  });

  it.each([
    'strategy.exit("Exit", from_entry="Longer", stop=95)',
    'strategy.exit("Exit", from_entry="Long", stop=na)',
    'strategy.exit("Exit", from_entry="Long", stop=0)',
    'strategy.exit("Exit", from_entry="Long", stop=95, qty_percent=50)',
    'strategy.exit("Exit", stop=95)',
  ])('does not accept unproven protection: %s', (exit) => {
    files.set(pinePath, source(`strategy.entry("Long", strategy.long)\n${exit}`));
    expect(preflightStopLoss(pinePath).ok).toBe(false);
  });

  it('does not match mutable dynamic order IDs', () => {
    files.set(pinePath, source(`entryId = "Long"
strategy.entry(entryId, strategy.long)
strategy.exit("Exit", from_entry=entryId, stop=95)`));
    expect(preflightStopLoss(pinePath).ok).toBe(false);
  });

  it.each(['// strategy.entry("Long", strategy.long, stop=1)', 'text = "strategy.entry()"', 'if ('])(
    'fails closed on absent executable entries or invalid Pine: %s', body => {
      files.set(pinePath, source(body));
      expect(preflightStopLoss(pinePath).ok).toBe(false);
    },
  );

  it('reports unsupported execution separately from static stop pairing', () => {
    files.set(pinePath, protectedSource.replace('close > open', 'strategy.position_size == 0'));
    expect(preflightStopLoss(pinePath).ok).toBe(true);
    expect(preflightAutonomousStrategy(pinePath).ok).toBe(false);
  });
});

describe('Pine source-to-execution provenance', () => {
  it('creates isolated runtimes from the exact module captured by generated code', async () => {
    const loaded = await loadPineSimulationModule('LoaderFixture.pine');
    expect(loaded.createRuntime).toBeTypeOf('function');
    const runtime = loaded.createRuntime!(loaded.settings, { strategyMode: true, initialCapital: 1000 });
    const other = loaded.createRuntime!(loaded.settings, { strategyMode: true, initialCapital: 1000 });
    const result = runtime.run([
      { time: 0, open: 100, high: 110, low: 95, close: 105 },
      { time: 60_000, open: 106, high: 108, low: 104, close: 107 },
    ], loaded.pineMain);
    expect(result.trades).toHaveLength(1);
    expect(result.trades[0]).toMatchObject({ id: 'Long', entryPrice: 106, originalSl: 95 });
    expect(other).not.toBe(runtime);
    expect(other.close.get(0)).toBeUndefined();
  });

  it('refuses a missing runtime source rather than falling back to unverified JavaScript', async () => {
    vi.mocked(existsSync).mockReturnValueOnce(false);
    await expect(loadStrategyModule('LoaderFixture.pine')).rejects.toThrow('Root Pine runtime source is missing');
    expect(vi.mocked(existsSync)).toHaveBeenCalledWith(resolve(workspace, 'pine-runtime.ts'));
  });

  it('compiles the original BoxEngine for offline execution with its declaration and exact source hash', async () => {
    const loaded = await loadPineSimulationModule('ArpaBox_BoxEngine_Strategy.pine');
    const source = readFileSync(loaded.pinePath, 'utf-8');
    expect(loaded.sourceHash).toBe(createHash('sha256').update(source).digest('hex'));
    expect(loaded.strategyOptions).toMatchObject({ pyramiding: 100, default_qty_type: 'percent_of_equity',
      default_qty_value: 10, commission_value: 0.05, slippage: 2 });
  });

  it('keeps unsupported merged-source order modes blocked after the approved source repair', async () => {
    await expect(loadPineSimulationModule('ArpaBox_Strategy.pine')).rejects.toThrow('Global exit reservation');
  });
  it('compiles current Pine instead of executing a stale matching JS file', async () => {
    files.set(jsPath, 'throw new Error("Stale JS must never execute")');
    const loaded = await loadStrategyModule('LoaderFixture.js');
    expect(loaded.sourceHash).toBe(createHash('sha256').update(protectedSource).digest('hex'));
    expect(loaded.codeHash).toMatch(/^[a-f0-9]{64}$/);
    expect(loaded.runtimePath).toBe(resolve(workspace, 'pine-runtime.ts'));
    expect(vi.mocked(readFileSync).mock.calls.some(([path]) => String(path) === jsPath)).toBe(false);

    const entry = vi.fn();
    const exit = vi.fn();
    // Use the exact imported runtime, not an independent Series implementation.
    const runtime = await import(/* @vite-ignore */ pathToFileURL(loaded.runtimePath).href);
    const rt = new runtime.PineRuntime(loaded.settings);
    rt.strategy.entry = entry;
    rt.strategy.exit = exit;
    rt.feedCandle({ time: 1, open: 100, high: 110, low: 90, close: 105 });
    loaded.pineMain(rt);
    expect(entry).toHaveBeenCalledWith('Long', 1);
    expect(exit.mock.calls[0][7]).toBe(90);
  });

  it('reflects a source change immediately and changes both hashes', async () => {
    const first = await loadStrategyModule('LoaderFixture.pine');
    files.set(pinePath, protectedSource.replace('stop=low', 'stop=low - 1'));
    const second = await loadStrategyModule('LoaderFixture.pine');
    expect(second.sourceHash).not.toBe(first.sourceHash);
    expect(second.codeHash).not.toBe(first.codeHash);
  });

  it.each(['../LoaderFixture.pine', 'C:\\outside.pine', '\\outside.pine', 'LoaderFixture.txt'])(
    'rejects invalid selection paths: %s', async path => {
      await expect(loadStrategyModule(path)).rejects.toThrow('Invalid strategy path');
    },
  );

  it('rejects a parse failure even when old generated JS exists', async () => {
    files.set(pinePath, source('if ('));
    files.set(jsPath, 'module.exports = { pineMain() {} };');
    await expect(loadStrategyModule('LoaderFixture.js')).rejects.toThrow('Pine parse failed');
  });

  it('rejects unsupported calls before loading any executable module', async () => {
    files.set(pinePath, protectedSource + '\ndaily = request.security("TEST", "D", close)\n');
    await expect(loadStrategyModule('LoaderFixture.pine')).rejects.toThrow('request.security');
  });
});
