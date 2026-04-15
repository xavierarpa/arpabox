/** Mirrors the [general] section of arpabox.toml. */
export interface GeneralConfig {
  default_platform: string;
}

/** Mirrors the [backtest] section of arpabox.toml. */
export interface BacktestConfig {
  source: string;
  symbols: string[];
  period: string;
  count: number;
  range_mode: string;
  range_period: string;
  range_start: string;
  range_end: string;
  capital: number;
  risk_pct: number;
  max_trades: number;
  session: string;
  use_cache: boolean;
}

/** Mirrors the [mt5] section. */
export interface Mt5Config {
  terminal_path: string;
}

/** Mirrors the [pine_tools] section. */
export interface PineToolsConfig {
  pines_dir: string;
  sub_indicators_dir: string;
  python_output_dir: string;
  mql5_output_dir: string;
  manifest: string;
}

/** Mirrors the [logs] section. */
export interface LogsConfig {
  base_dir: string;
}

/** Mirrors the [deploy] section. */
export interface DeployConfig {
  mt5_indicators: string;
  mt5_experts: string;
}

/** Full parsed arpabox.toml structure. */
export interface ArpaboxConfig {
  general: GeneralConfig;
  backtest: BacktestConfig;
  mt5: Mt5Config;
  pine_tools: PineToolsConfig;
  logs: LogsConfig;
  deploy: DeployConfig;
}

/** Dropdown option lists for select fields. */
export const CONFIG_OPTIONS = {
  platforms: ['etoro', 'metatrader5', 'tradingview'],
  sources: ['etoro', 'yahoo', 'mt5', 'csv', 'ibkr'],
  periods: ['1m', '5m', '15m', '30m', '1H', '4H', '1D', '1W'],
  rangeModes: ['count', 'period', 'dates'],
  rangePeriods: ['1d', '5d', '1mo', '3mo', '6mo', '1y', '2y', '5y', 'max'],
  sessions: ['always', 'strict', 'extended'],
} as const;

/** Default config when arpabox.toml is missing fields. */
export const DEFAULT_CONFIG: ArpaboxConfig = {
  general: { default_platform: 'etoro' },
  backtest: {
    source: 'etoro',
    symbols: ['GOLD.24-7'],
    period: '1m',
    count: 1000,
    range_mode: 'count',
    range_period: '1y',
    range_start: '',
    range_end: '',
    capital: 10_000,
    risk_pct: 0.01,
    max_trades: 3,
    session: 'always',
    use_cache: true,
  },
  mt5: { terminal_path: '' },
  pine_tools: {
    pines_dir: 'scripts/pines/pine',
    sub_indicators_dir: 'scripts/pines/pine/subindicators',
    python_output_dir: 'scripts/pines/py',
    mql5_output_dir: 'scripts/pines/mq5',
    manifest: 'scripts/tools/pines2pine/manifest.json',
  },
  logs: { base_dir: 'logs' },
  deploy: { mt5_indicators: 'Indicators/ArpaBox', mt5_experts: 'Experts/ArpaBox' },
};
