import { pathToFileURL } from 'node:url';
import type { PineEngineRunFn } from '@arpabox/core';
import { makeRunPine, type PineSimulationModule } from '@arpabox/tradingview';
import { loadPineSimulationModule, type LoadedStrategy } from '../operate/strategy-loader.js';
import type { PineRuntimeLike } from '../operate/pine-types.js';

export interface SimulationSymbolMetadata {
  minTick: number;
  pointValue: number;
  timezone: string;
}

/** Only known chart values or explicit offline assumptions, never inferred broker facts. */
export interface PineRuntimeMetadata {
  timeframe?: string;
  minTick?: number;
  pointValue?: number;
  timezone?: string;
  initialCapital?: number;
}

export interface PineSimulationRequest {
  strategy: string;
  symbol: string;
  period: string;
  capital?: number;
  strategy_inputs?: Record<string, unknown>;
  symbol_metadata?: SimulationSymbolMetadata;
  pine_runtime?: PineRuntimeMetadata;
}

export interface PineSimulation {
  runPine: PineEngineRunFn;
  initialCapital: number;
  pineRuntime: PineRuntimeMetadata;
  simulation: Record<string, unknown>;
}

const PINE_TIMEFRAMES: Record<string, string> = {
  '1m': '1', '5m': '5', '15m': '15', '30m': '30',
  '1H': '60', '4H': '240', '1D': '1D', '1W': '1W',
};

export function resolvePineRuntimeMetadata(
  period?: string,
  capital?: number,
  provided?: PineRuntimeMetadata,
  symbolMetadata?: SimulationSymbolMetadata,
): PineRuntimeMetadata {
  if (provided !== undefined && (!provided || typeof provided !== 'object' || Array.isArray(provided))) {
    throw new Error('pine_runtime must be an object containing known chart metadata or explicit simulation assumptions.');
  }
  const requestedPeriod = period ?? provided?.timeframe;
  const timeframe = requestedPeriod === undefined ? undefined
    : Object.hasOwn(PINE_TIMEFRAMES, requestedPeriod) ? PINE_TIMEFRAMES[requestedPeriod]
      : Object.values(PINE_TIMEFRAMES).includes(requestedPeriod) ? requestedPeriod : undefined;
  if (requestedPeriod !== undefined && !timeframe) throw new Error(`Invalid simulation timeframe: ${requestedPeriod}`);
  if (provided?.timeframe !== undefined && provided.timeframe !== timeframe) {
    throw new Error('pine_runtime.timeframe must match the selected chart period in Pine resolution format.');
  }
  if (capital !== undefined && provided?.initialCapital !== undefined && capital !== provided.initialCapital) {
    throw new Error('pine_runtime.initialCapital conflicts with the requested simulation capital.');
  }
  const initialCapital = capital ?? provided?.initialCapital ?? 10_000;
  if (typeof initialCapital !== 'number' || !Number.isFinite(initialCapital) || initialCapital <= 0) {
    throw new Error('Simulation capital must be a positive finite number.');
  }
  const runtime: PineRuntimeMetadata = { ...(timeframe ? { timeframe } : {}), initialCapital };
  for (const key of ['minTick', 'pointValue', 'timezone'] as const) {
    if (provided?.[key] !== undefined && symbolMetadata?.[key] !== undefined && provided[key] !== symbolMetadata[key]) {
      throw new Error(`pine_runtime.${key} conflicts with symbol_metadata.${key}.`);
    }
  }
  for (const key of ['minTick', 'pointValue'] as const) {
    const value = symbolMetadata?.[key] ?? provided?.[key];
    if (value !== undefined) {
      if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) throw new Error(`Symbol metadata requires positive minTick and pointValue (${key}).`);
      runtime[key] = value;
    }
  }
  const timezone = symbolMetadata?.timezone ?? provided?.timezone;
  if (timezone !== undefined) {
    if (typeof timezone !== 'string' || !timezone.trim()) throw new Error('Symbol metadata requires an explicit timezone.');
    try { new Intl.DateTimeFormat('en', { timeZone: timezone }); }
    catch { throw new Error(`Invalid symbol timezone: ${timezone}`); }
    runtime.timezone = timezone;
  }
  return runtime;
}

export function validateSimulationMetadata(req: PineSimulationRequest): Required<PineRuntimeMetadata> {
  const metadata = resolvePineRuntimeMetadata(req.period, req.capital, req.pine_runtime, req.symbol_metadata);
  if (!metadata || ![metadata.minTick, metadata.pointValue].every(value => typeof value === 'number' && Number.isFinite(value) && value > 0)) {
    throw new Error(`Symbol metadata for ${req.symbol} requires positive minTick and pointValue; provide chart metadata or explicit offline assumptions.`);
  }
  if (typeof metadata.timezone !== 'string' || !metadata.timezone.trim()) {
    throw new Error(`Symbol metadata for ${req.symbol} requires an explicit timezone.`);
  }
  if (req.strategy_inputs !== undefined && (!req.strategy_inputs || typeof req.strategy_inputs !== 'object' || Array.isArray(req.strategy_inputs))) {
    throw new Error('Strategy inputs must be an object keyed by Pine input key, variable or title.');
  }
  return metadata as Required<PineRuntimeMetadata>;
}

export async function createPineSimulation(req: PineSimulationRequest, loaded?: LoadedStrategy): Promise<PineSimulation> {
  const metadata = validateSimulationMetadata(req);
  const source = loaded ?? await loadPineSimulationModule(req.strategy);
  const runtime = await import(/* @vite-ignore */ pathToFileURL(source.runtimePath).href);
  const module: PineSimulationModule = {
    PineRuntime: runtime.PineRuntime,
    pineMain: rt => { source.pineMain(rt as PineRuntimeLike); },
    settings: source.settings,
    strategyOptions: { ...source.strategyOptions },
  };
  const initialCapital = metadata.initialCapital;
  const options = {
    ...metadata,
    inputOverrides: req.strategy_inputs,
  };
  const runPine = makeRunPine(req.strategy, options, module);
  // Validate declaration costs/sizing before downloading data, even on empty runs.
  const probe = new runtime.PineRuntime({
    ...source.settings, inputs: source.settings.inputs.map(input => ({ ...input })),
    styles: source.settings.styles.map(style => ({ ...style })),
  }, { ...options, strategyMode: true });
  probe.strategy.configure(module.strategyOptions);
  return {
    runPine,
    initialCapital,
    pineRuntime: metadata,
    simulation: {
      execution_mode: 'offline',
      source: req.strategy.replace(/\.js$/i, '.pine'),
      source_hash: source.sourceHash,
      code_hash: source.codeHash,
      runtime: 'workspace:pine-runtime.ts',
      symbol: req.symbol,
      timeframe: options.timeframe,
      symbol_metadata: { minTick: metadata.minTick, pointValue: metadata.pointValue, timezone: metadata.timezone },
      pine_runtime: metadata,
      strategy_options: module.strategyOptions,
      initial_capital: initialCapital,
      input_overrides: req.strategy_inputs ?? {},
      assumptions: [
        'Offline OHLC simulation, not TradingView equivalence or autonomous execution approval.',
        'Symbol metadata is caller-supplied; verify tick size, point value and exchange timezone.',
        'Pending market orders fill at the next bar open; remaining positions close at the final bar.',
        'Intrabar tick order is unavailable; fills use the runtime OHLC model. time() session alignment supports UTC only.',
        'Pine declaration sizing and costs apply; generic risk, max-trades and session controls do not rewrite source rules.',
        'Trade risk_amount, when known, is original-stop notional risk for the closed Pine quantity; gaps and fees are not included.',
        ...(req.capital === undefined && req.pine_runtime?.initialCapital === undefined ? ['Initial capital defaults to 10000 because no simulation capital was supplied.'] : []),
      ],
    },
  };
}
