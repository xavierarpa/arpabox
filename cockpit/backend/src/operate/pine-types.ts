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

export interface PineStrategyOptions {
  pyramiding?: number;
  default_qty_type?: 'fixed' | 'cash' | 'percent_of_equity';
  default_qty_value?: number;
  commission_type?: string;
  commission_value?: number;
  slippage?: number;
}

export interface PineTradeView {
  valueOf(): number;
  entry_id(index: number): string;
  entry_bar_index(index: number): number;
  entry_price(index: number): number;
  size(index: number): number;
  exit_bar_index?(index: number): number;
  exit_price?(index: number): number;
  profit?(index: number): number;
}

export interface PineRuntimeOptions {
  strategyMode?: boolean;
  initialCapital?: number;
  pointValue?: number;
  minTick?: number;
  timezone?: string;
  /** Pine resolution, e.g. "5" for M5, "60" for H1 or "1D" for D1. */
  timeframe?: string;
}

/**
 * Strategy methods we forward to the OrderRouter. We intercept these via
 * monkey-patching after the runtime is constructed.
 */
export interface PineStrategyLike {
  configure?: (options: PineStrategyOptions) => void;
  readonly position_size?: number;
  readonly position_avg_price?: number;
  readonly equity?: number;
  readonly netprofit?: number;
  readonly opentrades?: PineTradeView;
  readonly closedtrades?: PineTradeView;
  entry: (
    id: string,
    direction: number,
    qty?: number | null,
    /** Pending entry price, not a take-profit. Unsupported by Operate. */
    limit?: number | null,
    /** Stop-entry trigger, never a protective stop-loss. Unsupported by Operate. */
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
    /** Protective stop-loss paired through fromEntry. */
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
  lastBarIndex?: number;
  open: PineSeriesLike;
  high: PineSeriesLike;
  low: PineSeriesLike;
  close: PineSeriesLike;
  feedCandle: (candle: Candle) => void;
  historyGet?: (key: string, current: unknown, barsBack: number) => unknown;
  commitHistory?: (values: Record<string, unknown>) => void;
}

export type PineMainFn = (rt: PineRuntimeLike) => unknown;

export interface PineSimulationTrade {
  id: string;
  direction: number;
  qty: number;
  entryPrice: number;
  entryBar: number;
  entryTime: number;
  exitPrice: number;
  exitBar: number;
  exitTime: number;
  pnl: number;
  exitReason: string;
  slPrice: number;
  originalSl: number;
  mae: number;
  mfe: number;
}

export interface PineSimulationResult {
  trades: PineSimulationTrade[];
  equityCurve: number[];
  strategyState: Record<string, unknown>;
  boxes: unknown[];
  lines: unknown[];
  labels: unknown[];
  plots: Record<string, unknown>;
  plotShapes: Record<string, unknown>;
  plotMeta: Record<string, Record<string, unknown>>;
  barCount: number;
  indicatorName: string;
}

export interface PineRuntimeInstanceLike extends PineRuntimeLike {
  run(candles: Candle[], main: PineMainFn): PineSimulationResult;
}

export type PineRuntimeFactory = (settings: PineSettings, options?: PineRuntimeOptions) => PineRuntimeInstanceLike;
