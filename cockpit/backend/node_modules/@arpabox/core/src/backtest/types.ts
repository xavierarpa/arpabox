/** Backtest data types — Trade and BacktestResult. */

export interface SlMove {
  t: string;
  p: number;
}

export interface TpMove {
  t: string;
  p: number;
}

export interface Trade {
  direction: string;  // "SHORT" | "LONG"
  entryPrice: number;
  exitPrice: number | null;
  entryTime: string;
  exitTime: string;
  exitReason: string;
  sl: SlMove[];
  tp: TpMove[];
}

export interface BacktestResult {
  trades: Trade[];
  equityCurve: number[];
  initialCapital: number;
}

export function createTrade(partial?: Partial<Trade>): Trade {
  return {
    direction: '',
    entryPrice: 0,
    exitPrice: null,
    entryTime: '',
    exitTime: '',
    exitReason: '',
    sl: [],
    tp: [],
    ...partial,
  };
}

export function createBacktestResult(partial?: Partial<BacktestResult>): BacktestResult {
  return {
    trades: [],
    equityCurve: [],
    initialCapital: 10_000,
    ...partial,
  };
}
