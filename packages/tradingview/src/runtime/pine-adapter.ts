// PineEngine adapter — loads a CommonJS strategy module from
// `scripts/pines/js/` and exposes a `PineEngineRunFn` that runs it against
// pre-fetched candles via the shared `PineRuntime` (compiled from
// `pine-runtime.ts` to `scripts/pines/js/pine-runtime.js`).
//
// This bridges the ESM TypeScript world (packages/tradingview) with the
// auto-generated CommonJS strategies under scripts/pines/js/.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, isAbsolute, relative, resolve } from 'node:path';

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

export interface PineRuntimeCtor {
  new (
    settings: { indicator: string; inputs: unknown[]; styles: unknown[] },
    opts?: { strategyMode?: boolean; initialCapital?: number; pointValue?: number; minTick?: number; timezone?: string; timeframe?: string },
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
      configure?: (options: Record<string, unknown>) => void;
      readonly equity?: number;
    };
  };
}

interface StrategyModule {
  pineMain: (rt: unknown) => void;
  PINE_SETTINGS?: { strategy?: string; indicator?: string; inputs?: unknown[]; styles?: unknown[] };
  PINE_DECL_KIND?: string;
}

export interface RunPineOptions {
  initialCapital?: number;
  pointValue?: number;
  inputOverrides?: Record<string, unknown>;
  minTick?: number;
  timezone?: string;
  timeframe?: string;
}

/** Inject a freshly compiled source and its exact runtime without package cycles. */
export interface PineSimulationModule {
  PineRuntime: PineRuntimeCtor;
  pineMain: (rt: unknown) => void;
  settings: { indicator: string; inputs: unknown[]; styles: unknown[] };
  strategyOptions: Record<string, unknown>;
}

export interface RunPineControlOptions {
  capital?: unknown;
  riskPct?: unknown;
  maxTrades?: unknown;
  session?: unknown;
}

function finiteNumber(value: unknown): number | undefined {
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

export function buildRunPineOptions(opts: RunPineControlOptions): RunPineOptions {
  const inputOverrides: Record<string, unknown> = {};
  const riskPct = finiteNumber(opts.riskPct);
  const maxTrades = finiteNumber(opts.maxTrades);
  const capital = finiteNumber(opts.capital);
  const session = typeof opts.session === 'string' ? opts.session : 'always';

  if (riskPct != null) inputOverrides['Risk % per trade'] = riskPct * 100;
  if (maxTrades != null) inputOverrides['Max trades/day'] = maxTrades;
  if (session !== 'always') inputOverrides['Session Filter'] = true;

  return {
    initialCapital: capital,
    inputOverrides,
  };
}

function resolveStrategyPath(scriptsDir: string, strategyFile: string): string {
  if (!/^[\w./-]+\.js$/.test(strategyFile) || strategyFile.includes('..') || strategyFile.includes('\\')) {
    throw new Error(`Invalid strategy script path: ${strategyFile}`);
  }
  const full = resolve(scriptsDir, strategyFile);
  const rel = relative(scriptsDir, full);
  if (rel.startsWith('..') || isAbsolute(rel)) {
    throw new Error(`Strategy script is outside scripts/pines/js: ${strategyFile}`);
  }
  return full;
}

function applyInputOverrides(inputs: unknown[], overrides?: Record<string, unknown>): unknown[] {
  if (!overrides || Object.keys(overrides).length === 0) return inputs;
  return inputs.map((input) => {
    if (!input || typeof input !== 'object') return input;
    const row = input as Record<string, unknown>;
    const key = typeof row['key'] === 'string' ? row['key'] : '';
    const variable = typeof row['var'] === 'string' ? row['var'] : '';
    const title = typeof row['title'] === 'string' ? row['title'] : '';
    const value = key in overrides ? overrides[key] : variable in overrides ? overrides[variable] : title in overrides ? overrides[title] : undefined;
    return value === undefined ? row : { ...row, value };
  });
}

/**
 * Build a `PineEngineRunFn` that executes the named strategy module.
 *
 * @param strategyFile - filename inside `scripts/pines/js/`, e.g.
 *   `ArpaBox_Strategy.js`. Defaults to the canonical ArpaBox strategy.
 */
export function makeRunPine(
  strategyFile = 'ArpaBox_Strategy.js',
  options: RunPineOptions = {},
  compiled?: PineSimulationModule,
): PineEngineRunFn {
  const scriptsDir = compiled ? '' : resolveScriptsDir();
  const runtimeMod = compiled ?? require(`${scriptsDir}/pine-runtime.js`) as { PineRuntime: PineRuntimeCtor };
  const strategyMod: StrategyModule = compiled
    ? { pineMain: compiled.pineMain, PINE_SETTINGS: compiled.settings, PINE_DECL_KIND: 'strategy' }
    : require(resolveStrategyPath(scriptsDir, strategyFile)) as StrategyModule;
  if (strategyMod.PINE_DECL_KIND !== 'strategy') {
    throw new Error(`Pine script ${strategyFile} is ${strategyMod.PINE_DECL_KIND ?? 'untyped'}, not strategy.`);
  }
  if (typeof strategyMod.pineMain !== 'function') {
    throw new Error(`Pine script ${strategyFile} does not export pineMain().`);
  }
  const rawInputs = Array.isArray(strategyMod.PINE_SETTINGS?.inputs)
    ? strategyMod.PINE_SETTINGS.inputs
    : [];
  const settings = {
    indicator: strategyMod.PINE_SETTINGS?.strategy ?? strategyMod.PINE_SETTINGS?.indicator ?? 'ArpaBox',
    inputs: applyInputOverrides(rawInputs, options.inputOverrides),
    styles: Array.isArray(strategyMod.PINE_SETTINGS?.styles) ? strategyMod.PINE_SETTINGS.styles : [],
  };

  return (candleDicts: Record<string, unknown>[]): PineEngineResult => {
    // strategyMode=true tells the Strategy to actually record entries/exits
    // when pine2js-generated code calls strategy.entry/exit/close.
    // Without this flag, every backtest produces 0 trades.
    const cloneRecord = (value: unknown): unknown => value && typeof value === 'object' ? { ...value } : value;
    const runtimeSettings = compiled ? {
      ...settings, inputs: settings.inputs.map(cloneRecord), styles: settings.styles.map(cloneRecord),
    } : settings;
    const rt = new runtimeMod.PineRuntime(runtimeSettings, {
      strategyMode: true,
      initialCapital: options.initialCapital,
      pointValue: options.pointValue,
      minTick: options.minTick,
      timezone: options.timezone,
      timeframe: options.timeframe,
    });
    if (compiled) rt.strategy.configure?.(compiled.strategyOptions);
    const candles = (candleDicts as unknown as CandleDict[]).map(c => ({
      time: typeof c.t === 'string' ? (compiled ? Date.parse(c.t) : Date.parse(c.t) / 1000) : c.t,
      open: c.o, high: c.h, low: c.l, close: c.c, volume: c.v,
    }));
    if (compiled && candles.some((c, i) => ![c.time, c.open, c.high, c.low, c.close].every(Number.isFinite)
      || c.high < Math.max(c.open, c.close, c.low) || c.low > Math.min(c.open, c.close)
      || (i > 0 && c.time <= candles[i - 1].time))) {
      throw new Error('Invalid candle data: expected finite OHLC prices and strictly increasing timestamps.');
    }
    const result = rt.run(candles, strategyMod.pineMain);
    const pendingEntries = Object.keys(rt.strategy.getState().pendingEntries);
    const equityCurve = compiled ? [...result.equityCurve] : result.equityCurve;
    // run() liquidates after the final bar sample; include the actual closing fees.
    if (compiled && equityCurve.length && Number.isFinite(rt.strategy.equity)) {
      equityCurve[equityCurve.length - 1] = rt.strategy.equity!;
    }
    const trades = compiled && typeof options.pointValue === 'number' && Number.isFinite(options.pointValue) && options.pointValue > 0
      ? result.trades.map(raw => {
        if (!raw || typeof raw !== 'object') return raw;
        const trade = raw as Record<string, unknown>;
        const pointValue = options.pointValue!;
        const stopDistance = typeof trade.entryPrice === 'number' && typeof trade.originalSl === 'number'
          && trade.originalSl !== 0 && (trade.direction === 1 || trade.direction === -1)
          ? (trade.entryPrice - trade.originalSl) * trade.direction : NaN;
        const riskAmount = typeof trade.qty === 'number' && trade.qty > 0 && stopDistance >= 0
          ? stopDistance * trade.qty * pointValue : NaN;
        return {
          ...trade,
          point_value: pointValue,
          ...(Number.isFinite(riskAmount) ? { risk_amount: riskAmount } : {}),
        };
      }) : result.trades;
    return {
      strategyState: result.strategyState,
      pendingEntries,
      trades,
      equityCurve,
    };
  };
}
