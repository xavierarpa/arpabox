/** Backtest report data models — derived from summary.json + trades.jsonl */

export interface PineRuntimeMetadata {
  timeframe?: string;
  initialCapital?: number;
  minTick?: number;
  pointValue?: number;
  timezone?: string;
}

export interface BacktestSummary {
  instruments: number;
  period: string;
  candles: number;
  date_start?: string;
  date_end?: string;
  initial_capital_per_instrument: number;
  total_initial_capital: number;
  total_final_equity: number;
  metrics: BacktestMetrics;
  trade_stats: TradeStats;
}

export interface BacktestMetrics {
  total_trades: number;
  wins: number;
  losses: number;
  win_rate: number;
  avg_win: number;
  avg_loss: number;
  profit_factor: number;
  expectancy: number;
  kelly_fraction: number;
  net_pnl: number;
  worst_instrument_drawdown_pct?: number;
  avg_sharpe_ratio?: number;
}

export interface TradeStats {
  sl_moved_to_be: number;
  sl_trailed: number;
}

export interface SlMove {
  t: string;
  p: number;
}

export interface TpMove {
  t: string;
  p: number;
}

/** Source-only trade from trades.jsonl */
export interface BacktestTrade {
  dir: 'LONG' | 'SHORT';
  entry: number;
  exit: number;
  t_in: string;
  t_out: string;
  reason: string;
  sl: SlMove[];
  tp: TpMove[];
  symbol: string;
  pnl?: number;
  qty?: number;
  point_value?: number;
  commission?: number;
  risk_amount?: number;
}

/** Minimal candle for MAE/MFE computation */
export interface Candle {
  t: string;
  o: number;
  h: number;
  l: number;
  c: number;
}

/** Derived trade fields computed on read */
export interface DerivedTrade extends BacktestTrade {
  pnl: number;
  pnl_source: 'reported' | 'estimated';
  quantity_source: 'reported' | 'estimated';
  r_multiple: number;
  sl_initial: number;
  sl_final: number;
  tp_initial: number;
  sl_count: number;
  tp_count: number;
  mae: number;
  mfe: number;
  risk_price: number;
  rr_ratio: number;
  entry_date: string;
  exit_date: string;
  day_of_week: string;
  cumulative_r: number;
  lot_size: number;
  duration_ms: number;
}

/** Stat card configuration for the stats overview grid */
export interface StatConfig {
  value: string;
  label: string;
  tooltip: string;
  colorClass: 'positive' | 'negative' | 'neutral';
}

/** Gantt bar data for the timeline chart */
export interface GanttBar {
  label: string;
  entry: string;
  exit: string;
  pnl: number;
  duration: string;
}

// ── Per-instrument models (from {symbol}/summary.json) ──────────

export interface InstrumentMetrics {
  total_trades: number;
  wins: number;
  losses: number;
  win_rate: number;
  avg_win: number;
  avg_loss: number;
  profit_factor: number;
  expectancy: number;
  max_drawdown_pct: number;
  max_drawdown_abs: number;
  net_pnl: number;
  sharpe_ratio: number;
  risk_of_ruin: number;
  kelly_fraction: number;
}

export interface MonteCarlo {
  iterations: number;
  median_final_equity: number;
  p5_equity: number;
  p95_equity: number;
  prob_ruin: number;
  median_max_drawdown_pct: number;
}

export interface InstrumentSummary {
  metrics: InstrumentMetrics;
  monte_carlo: MonteCarlo;
  initial_capital: number;
  final_equity: number;
  trade_stats: TradeStats;
}
