// MT5 Terminal Manager — Type definitions

export interface Mt5Account {
  id: string;
  login: number;
  password: string;
  server: string;
  symbol: string;   // Default chart symbol (e.g. XAUUSD)
  period: string;    // Default chart period (e.g. H1)
}

/** Lightweight account info for manual (external) EA registration. */
export interface Mt5ManualAccount {
  id: string;
  login: number;
  server: string;
}

export interface TerminalInstance {
  account: Mt5Account | Mt5ManualAccount;
  port: number;
  authToken: string;
  pid: number | null;
  portableDir: string;
  status: TerminalStatus;
  lastHealthCheck: number | null;
  /** True if this instance was registered manually (external EA). */
  manual?: boolean;
}

export type TerminalStatus =
  | 'provisioning'
  | 'starting'
  | 'running'
  | 'unhealthy'
  | 'stopped'
  | 'error';

export interface HealthResponse {
  ok: boolean;
  login: number;
  server: string;
  name: string;
  company: string;
  build: number;
}

export interface AccountInfoResponse {
  login: number;
  server: string;
  name: string;
  currency: string;
  balance: number;
  equity: number;
  margin: number;
  free_margin: number;
  margin_level: number;
  profit: number;
  leverage: number;
  trade_allowed: boolean;
  trade_expert: boolean;
  trade_mode: number;
  operate_protocol?: number;
  server_time?: number;
  utc_time?: number;
  margin_mode?: number;
  terminal_trade_allowed?: boolean;
  mql_trade_allowed?: boolean;
}

export interface PositionResponse {
  ticket: number;
  symbol: string;
  type: 'buy' | 'sell';
  volume: number;
  open_price: number;
  current_price: number;
  sl: number;
  tp: number;
  profit: number;
  swap: number;
  magic: number;
  comment: string;
  open_time: number;
  open_time_msc?: number;
  identifier?: number;
}

export interface OrderResponse {
  ticket: number;
  symbol: string;
  type: string;
  volume_initial: number;
  volume_current: number;
  open_price: number;
  sl: number;
  tp: number;
  magic: number;
  comment: string;
  time_setup: number;
}
