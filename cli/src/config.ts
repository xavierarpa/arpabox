/** Loads arpabox.toml and defines wizard constants. */

import { readFileSync, existsSync, realpathSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseToml } from 'smol-toml';

// ── Timeframe: TV notation → core internal strings ──────────────────────────

export const TIMEFRAME_MAP: Record<string, string> = {
  '1m':  'OneMinute',
  '5m':  'FiveMinutes',
  '15m': 'FifteenMinutes',
  '30m': 'ThirtyMinutes',
  '1H':  'OneHour',
  '4H':  'FourHours',
  '1D':  'OneDay',
  '1W':  'OneWeek',
};

export const TIMEFRAME_LABELS = Object.keys(TIMEFRAME_MAP);

// ── Platforms ───────────────────────────────────────────────────────────────

export const PLATFORMS: Record<string, { enabled: boolean; cwd: string }> = {
  etoro:       { enabled: true,  cwd: 'scripts/platforms/etoro' },
  metatrader5: { enabled: false, cwd: 'scripts/platforms/metatrader5' },
  tradingview: { enabled: false, cwd: 'scripts/platforms/tradingview' },
};

// ── Data sources ────────────────────────────────────────────────────────────

export interface DataSource {
  label: string;
  desc: string;
  enabled: boolean;
  cwd: string;
}

export const DATA_SOURCES: Record<string, DataSource> = {
  etoro: { label: 'eToro API',     desc: 'Public REST, OHLCV direct',        enabled: true,  cwd: 'scripts/platforms/etoro' },
  yahoo: { label: 'Yahoo Finance', desc: 'Free, no API key (yfinance)',      enabled: true,  cwd: 'scripts/platforms/tradingview' },
  mt5:   { label: 'MetaTrader 5',  desc: 'Local MT5 terminal (MT5 open)',    enabled: true,  cwd: 'scripts/platforms/metatrader5' },
  csv:   { label: 'CSV Local',     desc: 'Load your own OHLCV dataset',      enabled: false, cwd: '' },
  ibkr:  { label: 'Interactive Brokers', desc: 'TWS API — institutional data', enabled: false, cwd: 'scripts/platforms/interactivebrokers' },
};

export const RANGE_CAPABILITIES: Record<string, string[]> = {
  etoro: ['count'],
  yahoo: ['count', 'period', 'dates'],
  mt5:   ['count', 'dates'],
  csv:   ['dates'],
  ibkr:  ['count', 'dates'],
};

export const RANGE_PERIODS = ['1d', '5d', '1mo', '3mo', '6mo', '1y', '2y', '5y', 'max'];

// ── Sessions & engines ──────────────────────────────────────────────────────

export const SESSIONS = [
  { value: 'always',   label: 'always   — no filter, 24/7' },
  { value: 'strict',   label: 'strict   — London 09-10 + NY 15:30-16:30 UTC' },
  { value: 'extended', label: 'extended — London 07-11 + NY 13:30-18 UTC' },
];

export const ENGINES = ['box', 'bubble', 'structure', 'pivot'];

// ── Yahoo inline symbols ────────────────────────────────────────────────────

const YAHOO_SYMBOLS: SymbolInfo[] = [
  { symbol: 'GOLD',    label: 'GOLD          (GC=F)',    group: 'Commodities' },
  { symbol: 'XAUUSD',  label: 'XAUUSD        (GC=F)',    group: 'Commodities' },
  { symbol: 'BTC',     label: 'BTC           (BTC-USD)',  group: 'Crypto' },
  { symbol: 'ETH',     label: 'ETH           (ETH-USD)',  group: 'Crypto' },
  { symbol: 'SOL',     label: 'SOL           (SOL-USD)',  group: 'Crypto' },
  { symbol: 'EURUSD',  label: 'EURUSD        (EURUSD=X)', group: 'Forex' },
  { symbol: 'GBPUSD',  label: 'GBPUSD        (GBPUSD=X)', group: 'Forex' },
  { symbol: 'USDJPY',  label: 'USDJPY        (USDJPY=X)', group: 'Forex' },
  { symbol: 'SPX500',  label: 'SPX500        (^GSPC)',    group: 'Indices' },
  { symbol: 'NSDQ100', label: 'NSDQ100       (^NDX)',     group: 'Indices' },
  { symbol: 'DJI',     label: 'DJI           (^DJI)',     group: 'Indices' },
  { symbol: 'AAPL',    label: 'AAPL',                     group: 'Stocks' },
  { symbol: 'TSLA',    label: 'TSLA',                     group: 'Stocks' },
  { symbol: 'NVDA',    label: 'NVDA',                     group: 'Stocks' },
  { symbol: 'MSFT',    label: 'MSFT',                     group: 'Stocks' },
  { symbol: 'AMZN',    label: 'AMZN',                     group: 'Stocks' },
  { symbol: 'META',    label: 'META',                     group: 'Stocks' },
  { symbol: 'GOOG',    label: 'GOOG',                     group: 'Stocks' },
];

export interface SymbolInfo {
  symbol: string;
  label: string;
  group: string;
}

export function loadSourceSymbols(root: string, source: string): SymbolInfo[] {
  if (source === 'etoro') {
    const path = resolve(root, 'scripts/platforms/etoro/config/instruments.json');
    if (!existsSync(path)) return [];
    const data = JSON.parse(readFileSync(path, 'utf-8'));
    return (data.instruments ?? []).map((inst: Record<string, string>) => ({
      symbol: inst.symbol,
      label: inst.alias ? `${inst.symbol}        (${inst.alias})` : inst.symbol,
      group: inst.type ?? '',
    }));
  }

  if (source === 'mt5') {
    const path = resolve(root, 'scripts/platforms/metatrader5/config/instruments.json');
    if (!existsSync(path)) return [];
    const data = JSON.parse(readFileSync(path, 'utf-8'));
    return (data.instruments ?? []).map((inst: Record<string, string>) => ({
      symbol: inst.symbol,
      label: `${inst.symbol}        ${inst.description ?? ''}`,
      group: '',
    }));
  }

  if (source === 'yahoo') return [...YAHOO_SYMBOLS];
  return [];
}

// ── Config types ────────────────────────────────────────────────────────────

export interface BacktestDefaults {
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
  strategy: string;
}

export interface WizardConfig {
  root: string;
  default_platform: string;
  backtest: BacktestDefaults;
  mt5_terminal_path: string;
  pines_dir: string;
  sub_indicators_dir: string;
  js_output_dir: string;
  mql5_output_dir: string;
  manifest: string;
  logs_base: string;
  deploy_mt5_indicators: string;
  deploy_mt5_experts: string;
  raw: Record<string, unknown>;
}

// ── Config loading ──────────────────────────────────────────────────────────

function findWorkspaceRoot(): string {
  // Strategy 1: walk up from cwd
  let current = process.cwd();
  for (let i = 0; i < 15; i++) {
    if (existsSync(resolve(current, 'arpabox.toml'))) return current;
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }

  // Strategy 2: walk up from the CLI's own location (handles npm link / global install)
  const cliFile = realpathSync(fileURLToPath(import.meta.url));
  current = dirname(cliFile);
  for (let i = 0; i < 15; i++) {
    if (existsSync(resolve(current, 'arpabox.toml'))) return current;
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }

  return process.cwd();
}

export function loadConfig(root?: string): WizardConfig {
  if (!root) root = findWorkspaceRoot();

  const tomlPath = resolve(root, 'arpabox.toml');
  const defaults: BacktestDefaults = {
    source: 'etoro', symbols: ['GOLD.24-7'], period: '1m', count: 1000,
    range_mode: 'count', range_period: '1y', range_start: '', range_end: '',
    capital: 10_000, risk_pct: 0.01, max_trades: 3, session: 'always',
    use_cache: true, strategy: 'ArpaBox_Strategy.py',
  };

  if (!existsSync(tomlPath)) {
    return {
      root, default_platform: 'etoro', backtest: defaults,
      mt5_terminal_path: '', pines_dir: 'scripts/pines/pine',
      sub_indicators_dir: 'scripts/pines/pine/subindicators',
      js_output_dir: 'scripts/pines/js', mql5_output_dir: 'scripts/pines/mq5',
      manifest: 'scripts/tools/pines2pine/manifest.json', logs_base: 'logs',
      deploy_mt5_indicators: 'Indicators/ArpaBox', deploy_mt5_experts: 'Experts/ArpaBox',
      raw: {},
    };
  }

  const data = parseToml(readFileSync(tomlPath, 'utf-8')) as Record<string, Record<string, unknown>>;
  const general = (data.general ?? {}) as Record<string, string>;
  const bt = (data.backtest ?? {}) as Record<string, unknown>;
  const mt5 = (data.mt5 ?? {}) as Record<string, string>;
  const pine = (data.pine_tools ?? {}) as Record<string, string>;
  const logs = (data.logs ?? {}) as Record<string, string>;
  const deploy = (data.deploy ?? {}) as Record<string, string>;

  return {
    root,
    default_platform: general.default_platform ?? 'etoro',
    backtest: {
      source:       (bt.source as string) ?? defaults.source,
      symbols:      (bt.symbols as string[]) ?? defaults.symbols,
      period:       (bt.period as string) ?? defaults.period,
      count:        (bt.count as number) ?? defaults.count,
      range_mode:   (bt.range_mode as string) ?? defaults.range_mode,
      range_period: (bt.range_period as string) ?? defaults.range_period,
      range_start:  (bt.range_start as string) ?? defaults.range_start,
      range_end:    (bt.range_end as string) ?? defaults.range_end,
      capital:      (bt.capital as number) ?? defaults.capital,
      risk_pct:     (bt.risk_pct as number) ?? defaults.risk_pct,
      max_trades:   (bt.max_trades as number) ?? defaults.max_trades,
      session:      (bt.session as string) ?? defaults.session,
      use_cache:    (bt.use_cache as boolean) ?? defaults.use_cache,
      strategy:     (bt.strategy as string) ?? defaults.strategy,
    },
    mt5_terminal_path:     mt5.terminal_path ?? '',
    pines_dir:             pine.pines_dir ?? 'scripts/pines/pine',
    sub_indicators_dir:    pine.sub_indicators_dir ?? 'scripts/pines/pine/subindicators',
    js_output_dir:         pine.js_output_dir ?? 'scripts/pines/js',
    mql5_output_dir:       pine.mql5_output_dir ?? 'scripts/pines/mq5',
    manifest:              pine.manifest ?? 'scripts/tools/pines2pine/manifest.json',
    logs_base:             logs.base_dir ?? 'logs',
    deploy_mt5_indicators: deploy.mt5_indicators ?? 'Indicators/ArpaBox',
    deploy_mt5_experts:    deploy.mt5_experts ?? 'Experts/ArpaBox',
    raw: data,
  };
}

export function resolvePeriod(tvLabel: string): string {
  const internal = TIMEFRAME_MAP[tvLabel];
  if (!internal) throw new Error(`Unknown timeframe: ${tvLabel}. Valid: ${TIMEFRAME_LABELS.join(', ')}`);
  return internal;
}

export function resolvePath(cfg: WizardConfig, relative: string): string {
  return resolve(cfg.root, relative);
}
