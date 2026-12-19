/**
 * Local mirror of the pine-runtime types we need from inside the cockpit
 * backend. The actual `pine-runtime.ts` lives at the repo root and is
 * imported dynamically (`import(pathToFileURL(...))`) at runtime, but
 * `cockpit/backend/tsconfig.json` pins `rootDir` to `src` so we cannot
 * `import type` across the boundary at compile time.
 *
 * Keep this file in sync with the public surface used by `runner.ts`,
 * `strategy-loader.ts`, and `aggregator.ts` only. It is **not** exhaustive.
 */

export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

export interface PineSettings {
  indicator: string;
  inputs: Array<Record<string, unknown>>;
  styles: Array<Record<string, unknown>>;
}

/**
 * Strategy methods we forward to the OrderRouter. We intercept these via
 * monkey-patching after the runtime is constructed.
 */
export interface PineStrategyLike {
  entry: (
    id: string,
    direction: number,
    qty?: number | null,
    limit?: number | null,
    stop?: number | null,
    ...rest: unknown[]
  ) => void;
  exit: (
    id: string,
    fromEntry?: string,
    qty?: number | null,
    qtyPercent?: number | null,
    profit?: number | null,
    limit?: number | null,
    loss?: number | null,
    stop?: number | null,
    ...rest: unknown[]
  ) => void;
  close: (id: string, ...rest: unknown[]) => void;
  processBar: (
    barIdx: number,
    time: number,
    open: number,
    high: number,
    low: number,
    close: number,
  ) => void;
}

/** Series-like accessor — runtime exposes `.get(barsBack)`. */
export interface PineSeriesLike<T = number> {
  get: (barsBack: number) => T | undefined;
}

export interface PineRuntimeLike {
  strategy: PineStrategyLike;
  barIndex: number;
  open: PineSeriesLike;
  high: PineSeriesLike;
  low: PineSeriesLike;
  close: PineSeriesLike;
  feedCandle: (candle: Candle) => void;
}

export type PineMainFn = (rt: PineRuntimeLike) => unknown;
