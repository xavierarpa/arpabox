// PineEngine adapter — loads a CommonJS strategy module from
// `scripts/pines/js/` and exposes a `PineEngineRunFn` that runs it against
// pre-fetched candles via the shared `PineRuntime` (compiled from
// `pine-runtime.ts` to `scripts/pines/js/pine-runtime.js`).
//
// This bridges the ESM TypeScript world (packages/tradingview) with the
// auto-generated CommonJS strategies under scripts/pines/js/.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

import type { PineEngineRunFn, PineEngineResult } from '@arpabox/core';

const require = createRequire(import.meta.url);

// Resolve scripts/pines/js relative to the repo root. The compiled
// adapter lives in packages/tradingview/dist/, so go up four levels
// (dist → tradingview → packages → repo) — but during dev (tsx) it lives
// in packages/tradingview/src/, so go up three. We try both and pick the
// first that resolves the runtime.
function resolveScriptsDir(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    resolve(here, '../../../scripts/pines/js'),    // dist/runtime → ../../.. = repo
    resolve(here, '../../../../scripts/pines/js'), // dist/runtime/sub → ../../../..
    resolve(here, '../../scripts/pines/js'),       // src/runtime → ../../ = repo (when tsx)
  ];
  for (const c of candidates) {
    try { require.resolve(`${c}/pine-runtime.js`); return c; } catch { /* try next */ }
  }
  throw new Error(
    'Could not locate scripts/pines/js/pine-runtime.js. Run ' +
    '`npm --prefix scripts/tools run build:pine-runtime` to generate it.',
  );
}

interface CandleDict {
  o: number; h: number; l: number; c: number; v?: number; t: number | string;
}

interface PineRuntimeCtor {
  new (
    settings: { indicator: string; inputs: unknown[]; styles: unknown[] },
    opts?: { strategyMode?: boolean; initialCapital?: number; pointValue?: number },
  ): {
    run(
      candles: Array<{ time: number; open: number; high: number; low: number; close: number; volume?: number }>,
      mainFn: (rt: unknown) => void,
    ): {
      trades: unknown[];
      equityCurve: number[];
      strategyState: Record<string, unknown>;
    };
    strategy: {
      getState(): { pendingEntries: Record<string, unknown> };
    };
  };
}

interface StrategyModule {
  pineMain: (rt: unknown) => void;
  PINE_SETTINGS: { strategy?: string; indicator?: string; inputs: unknown[]; styles: unknown[] };
}

/**
 * Build a `PineEngineRunFn` that executes the named strategy module.
 *
 * @param strategyFile - filename inside `scripts/pines/js/`, e.g.
 *   `ArpaBox_Strategy.js`. Defaults to the canonical ArpaBox strategy.
 */
export function makeRunPine(strategyFile = 'ArpaBox_Strategy.js'): PineEngineRunFn {
  const scriptsDir = resolveScriptsDir();
  const runtimeMod = require(`${scriptsDir}/pine-runtime.js`) as { PineRuntime: PineRuntimeCtor };
  const strategyMod = require(`${scriptsDir}/${strategyFile}`) as StrategyModule;
  const settings = {
    indicator: strategyMod.PINE_SETTINGS.indicator ?? strategyMod.PINE_SETTINGS.strategy ?? 'ArpaBox',
    inputs: strategyMod.PINE_SETTINGS.inputs,
    styles: strategyMod.PINE_SETTINGS.styles,
  };

  return (candleDicts: Record<string, unknown>[]): PineEngineResult => {
    // strategyMode=true tells the Strategy to actually record entries/exits
    // when pine2js-generated code calls strategy.entry/exit/close.
    // Without this flag, every backtest produces 0 trades.
    const rt = new runtimeMod.PineRuntime(settings, { strategyMode: true });
    const candles = (candleDicts as unknown as CandleDict[]).map(c => ({
      time: typeof c.t === 'string' ? Date.parse(c.t) / 1000 : c.t,
      open: c.o, high: c.h, low: c.l, close: c.c, volume: c.v,
    }));
    const result = rt.run(candles, strategyMod.pineMain);
    const pendingEntries = Object.keys(rt.strategy.getState().pendingEntries);
    return {
      strategyState: result.strategyState,
      pendingEntries,
      trades: result.trades,
      equityCurve: result.equityCurve,
    };
  };
}
