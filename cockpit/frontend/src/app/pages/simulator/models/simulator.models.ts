export interface SimulatorConfigResponse {
  sources: { id: string; label: string; enabled: boolean }[];
  symbols: Record<string, { symbol: string; label: string; group: string }[]>;
  scripts: string[];
  timeframes: string[];
  sessions: { value: string; label: string }[];
  defaults: Record<string, unknown>;
}

export interface SimulatorRunRequest {
  source: string;
  symbol: string;
  strategy: string;
  period: string;
  count: number;
  capital: number;
  risk_pct: number;
  max_trades: number;
  session: string;
  use_cache: boolean;
  strategy_inputs: Record<string, unknown>;
}

export interface SimulatorCandle {
  t: string;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export interface SimulatorTrade {
  id: number;
  dir: string;
  entry_bar: number;
  exit_bar: number | null;
  entry_price: number;
  exit_price: number | null;
  sl: number;
  tp: number | null;
  pnl: number;
  pips: number;
}

export interface SimulatorBar {
  index: number;
  indicators: Record<string, number | null>;
  signals: SimulatorSignal[];
  active_trades: number[];
  equity: number;
}

export interface SimulatorSignal {
  type: 'entry' | 'exit';
  dir: string;
  price: number;
  trade_id: number;
  pnl?: number;
}

export interface SimulatorSummary {
  total_trades: number;
  won: number;
  lost: number;
  win_rate: number;
  pnl: number;
  profit_factor: number;
  max_drawdown: number;
}

export interface SimulatorRunResponse {
  candles: SimulatorCandle[];
  bars: SimulatorBar[];
  trades: SimulatorTrade[];
  summary: SimulatorSummary;
  pine_runtime?: PineRuntimeMetadata;
}

export interface LiveSimulatorTrade extends SimulatorTrade {
  is_open: boolean;
  live_exit: number | null;
  live_pnl: number;
  live_pips: number;
  mfe: number;
  mae: number;
}

export type SimulatorPhase = 'config' | 'loading' | 'ready' | 'playing' | 'paused' | 'done';

// ── Manual Trading ─────────────────────────────────────

export type TradeDirection = 'LONG' | 'SHORT';

export interface SlTpMove {
  bar: number;
  price: number;
}

export interface ManualTrade {
  id: number;
  dir: TradeDirection;
  entry_bar: number;
  entry_price: number;
  sl: number;
  tp: number | null;
  sl_history: SlTpMove[];
  tp_history: SlTpMove[];
  exit_bar: number | null;
  exit_price: number | null;
  pnl: number;
  pips: number;
  status: 'open' | 'closed_sl' | 'closed_tp' | 'closed_manual';
}

export interface TradeOrder {
  dir: TradeDirection;
  sl: number;
  tp: number | null;
  riskPct: number;
}
import { PineRuntimeMetadata } from '../../../shared/models/backtest.models';
