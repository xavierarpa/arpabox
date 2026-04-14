/** Backtest report data models — derived from summary.json + trades.jsonl */

export interface BacktestSummary {
  instruments: number;
  period: string;
  candles: number;
  initial_capital_per_instrument: number;
  total_initial_capital: number;
  total_final_equity: number;
  metrics: BacktestMetrics;
  trade_stats: TradeStats;
  per_instrument: Record<string, InstrumentSummary>;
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
  worst_instrument_drawdown_pct: number;
  avg_sharpe_ratio: number;
}

export interface TradeStats {
  avg_bars_held: number;
  min_bars_held: number;
  max_bars_held: number;
  sl_moved_to_be: number;
  sl_trailed: number;
  avg_r_multiple: number;
  best_r: number;
  worst_r: number;
  avg_mae: number;
  avg_mfe: number;
}

export interface InstrumentSummary {
  metrics: InstrumentMetrics;
  monte_carlo: MonteCarlo;
  initial_capital: number;
  final_equity: number;
  trade_stats: TradeStats;
}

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

export interface BacktestTrade {
  type: string;
  direction: 'BULLISH' | 'BEARISH';
  entry: number;
  sl: number;
  sl_final: number;
  exit: number;
  lot: number;
  pnl: number;
  r_multiple: number;
  entry_bar: number;
  exit_bar: number;
  bars_held: number;
  entry_time: string;
  exit_time: string;
  exit_reason: string;
  sl_moved_be: boolean;
  sl_trailed: boolean;
  box_top: number;
  box_bottom: number;
  box_height: number;
  mae: number;
  mfe: number;
  symbol: string;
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
