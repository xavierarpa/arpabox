/** Backtest flow — 9-step interactive backtest wizard. */

import { select, input, checkbox, confirm } from '@inquirer/prompts';
import type { WizardConfig } from '../config.js';
import {
  DATA_SOURCES, TIMEFRAME_LABELS, RANGE_CAPABILITIES, RANGE_PERIODS,
  SESSIONS, resolvePeriod, loadSourceSymbols, resolvePath,
} from '../config.js';
import { summaryTable, success, error, info } from '../ui.js';
import { run } from '../spawn.js';

interface BacktestOpts {
  quick?: boolean;
  overrides?: Record<string, unknown>;
}

export async function runBacktest(cfg: WizardConfig, opts: BacktestOpts = {}): Promise<void> {
  let params: Record<string, unknown>;

  if (opts.quick) {
    params = defaultsFromConfig(cfg);
    if (opts.overrides) Object.assign(params, opts.overrides);
  } else {
    const result = await interactiveFlow(cfg);
    if (!result) return;
    params = result;
  }

  await showSummaryAndExecute(cfg, params);
}

// ── Interactive 9-step flow ─────────────────────────────────────────────────

async function interactiveFlow(cfg: WizardConfig): Promise<Record<string, unknown> | null> {
  // 1. Data source
  const sourceChoices = Object.entries(DATA_SOURCES)
    .filter(([, v]) => v.enabled)
    .map(([k, v]) => ({ value: k, name: `${v.label} — ${v.desc}` }));
  const source = await select({ message: 'Data source', choices: sourceChoices, default: cfg.backtest.source });

  // 2. Symbols
  const allSymbols = loadSourceSymbols(cfg.root, source);
  let symbols: string[];
  if (allSymbols.length > 0) {
    const symbolChoices = allSymbols.map(s => ({
      value: s.symbol,
      name: s.label,
      checked: cfg.backtest.symbols.includes(s.symbol),
    }));
    symbols = await checkbox({ message: 'Symbol(s)', choices: symbolChoices });
    if (symbols.length === 0) { error('Select at least one symbol.'); return null; }
  } else {
    const raw = await input({ message: 'Symbol(s) (comma-separated)', default: cfg.backtest.symbols.join(', ') });
    symbols = raw.split(',').map(s => s.trim()).filter(Boolean);
  }

  // 3. Strategy file
  const strategy = await input({ message: 'Strategy file', default: cfg.backtest.strategy });

  // 4. Timeframe
  const period = await select({
    message: 'Timeframe',
    choices: TIMEFRAME_LABELS.map(t => ({ value: t, name: t })),
    default: cfg.backtest.period,
  });

  // 5. Range mode
  const caps = RANGE_CAPABILITIES[source] ?? ['count'];
  let rangeMode = 'count';
  let count = cfg.backtest.count;
  let rangePeriod = cfg.backtest.range_period;
  let rangeStart = cfg.backtest.range_start;
  let rangeEnd = cfg.backtest.range_end;

  if (caps.length > 1) {
    rangeMode = await select({
      message: 'Range mode',
      choices: caps.map(c => ({ value: c, name: c })),
      default: cfg.backtest.range_mode,
    });
  }

  if (rangeMode === 'count') {
    const raw = await input({ message: 'Candle count', default: String(count), validate: v => /^\d+$/.test(v) || 'Positive integer required' });
    count = parseInt(raw, 10);
  } else if (rangeMode === 'period') {
    rangePeriod = await select({
      message: 'Period',
      choices: RANGE_PERIODS.map(p => ({ value: p, name: p })),
      default: rangePeriod,
    });
  } else {
    rangeStart = await input({ message: 'Start (YYYY-MM-DD)', default: rangeStart, validate: v => /^\d{4}-\d{2}-\d{2}$/.test(v) || 'Format: YYYY-MM-DD' });
    rangeEnd = await input({ message: 'End (YYYY-MM-DD, empty=today)', default: rangeEnd });
  }

  // 6. Capital
  const capitalRaw = await input({ message: 'Capital ($)', default: String(cfg.backtest.capital), validate: v => !isNaN(Number(v)) || 'Number required' });
  const capital = parseFloat(capitalRaw);

  // 7. Risk
  const riskRaw = await input({ message: 'Risk % (0.01 = 1%)', default: String(cfg.backtest.risk_pct), validate: v => !isNaN(Number(v)) || 'Number required' });
  const risk = parseFloat(riskRaw);

  // 8. Session
  const session = await select({
    message: 'Session schedule',
    choices: SESSIONS.map(s => ({ value: s.value, name: s.label })),
    default: cfg.backtest.session,
  });

  // 9. Max trades
  const maxRaw = await input({ message: 'Max trades/day', default: String(cfg.backtest.max_trades), validate: v => /^\d+$/.test(v) || 'Positive integer' });
  const maxTrades = parseInt(maxRaw, 10);

  // 10. Cache
  const useCache = await confirm({ message: 'Use cache?', default: cfg.backtest.use_cache });

  return {
    source, symbols, strategy, period, range_mode: rangeMode, count,
    range_period: rangePeriod, range_start: rangeStart, range_end: rangeEnd,
    capital, risk_pct: risk, max_trades: maxTrades, session, use_cache: useCache,
  };
}

// ── Summary + execute ───────────────────────────────────────────────────────

async function showSummaryAndExecute(cfg: WizardConfig, params: Record<string, unknown>): Promise<void> {
  const source = params.source as string;
  const symbols = params.symbols as string[];
  const rangeMode = params.range_mode as string;

  let rangeDisplay: string;
  if (rangeMode === 'count') rangeDisplay = `${params.count} candles`;
  else if (rangeMode === 'period') rangeDisplay = `Period: ${params.range_period}`;
  else rangeDisplay = `${params.range_start} → ${params.range_end || 'today'}`;

  summaryTable({
    'Data source': DATA_SOURCES[source]?.label ?? source,
    'Symbol(s)': symbols.join(', '),
    'Strategy': params.strategy as string,
    'Timeframe': params.period as string,
    'Range': rangeDisplay,
    'Capital': `$${(params.capital as number).toLocaleString()}`,
    'Risk': `${(params.risk_pct as number) * 100}%`,
    'Max trades/day': String(params.max_trades),
    'Session': params.session as string,
    'Cache': params.use_cache ? 'Yes' : 'No',
  }, 'Backtest Parameters');

  const ok = await confirm({ message: 'Execute?', default: true });
  if (!ok) return;

  await execute(cfg, params);
}

// ── Command builders ────────────────────────────────────────────────────────

function defaultsFromConfig(cfg: WizardConfig): Record<string, unknown> {
  const b = cfg.backtest;
  return {
    source: b.source, symbols: [...b.symbols], strategy: b.strategy,
    period: b.period, range_mode: b.range_mode, count: b.count,
    range_period: b.range_period, range_start: b.range_start, range_end: b.range_end,
    capital: b.capital, risk_pct: b.risk_pct, max_trades: b.max_trades,
    session: b.session, use_cache: b.use_cache,
  };
}

async function execute(cfg: WizardConfig, params: Record<string, unknown>): Promise<void> {
  const source = params.source as string;
  const meta = DATA_SOURCES[source];
  if (!meta?.enabled) { error(`Data source not available: ${source}`); return; }

  const cwd = resolvePath(cfg, meta.cwd);
  const symbols = params.symbols as string[];

  let cmd: string;
  let args: string[];

  if (source === 'yahoo') {
    ({ cmd, args } = buildCmdTv(params, symbols));
  } else if (source === 'mt5') {
    ({ cmd, args } = buildCmdMt5(params, symbols));
  } else {
    ({ cmd, args } = buildCmdEtoro(params, symbols));
  }

  const code = await run({ cmd, args, cwd });
  if (code === 0) success('Backtest completed.');
  else error(`Backtest finished with code ${code}.`);
}

function buildCmdEtoro(params: Record<string, unknown>, symbols: string[]): { cmd: string; args: string[] } {
  const periodInternal = resolvePeriod(params.period as string);
  const args = [
    '-m', 'tools', 'bot', 'backtest',
    '--period', periodInternal,
    '--symbol', ...symbols,
    '--capital', String(params.capital),
    '--risk-pct', String(params.risk_pct),
    '--max-trades', String(params.max_trades),
    '--session', params.session as string,
  ];

  const rangeMode = params.range_mode as string;
  if (rangeMode === 'count') args.push('--count', String(params.count));
  else if (rangeMode === 'period') args.push('--range-period', params.range_period as string);
  else if (rangeMode === 'dates') {
    args.push('--from', params.range_start as string);
    if (params.range_end) args.push('--to', params.range_end as string);
  }

  if (!params.use_cache) args.push('--no-cache');
  if (params.strategy) args.push('--strategy', params.strategy as string);

  return { cmd: 'node', args };
}

function buildCmdMt5(params: Record<string, unknown>, symbols: string[]): { cmd: string; args: string[] } {
  const periodInternal = resolvePeriod(params.period as string);
  const args = [
    '--import', 'tsx', '-e',
    `import('@arpabox/metatrader5').then(m => m.backtest(${JSON.stringify({period: 'placeholder'})}))`,
    '--period', periodInternal,
    '--capital', String(params.capital),
    '--risk-pct', String(params.risk_pct),
    '--max-trades', String(params.max_trades),
    '--session', params.session as string,
  ];

  const rangeMode = params.range_mode as string;
  if (rangeMode === 'count') args.push('--count', String(params.count));
  else if (rangeMode === 'dates') {
    args.push('--from', params.range_start as string);
    if (params.range_end) args.push('--to', params.range_end as string);
  }

  return { cmd: 'node', args };
}

const COUNT_TO_YF_PERIOD: [number, string][] = [
  [390, '1d'], [1_950, '5d'], [8_500, '1mo'], [25_000, '3mo'],
  [50_000, '6mo'], [100_000, '1y'], [200_000, '2y'], [500_000, '5y'],
];

function countToYfPeriod(count: number): string {
  for (const [threshold, period] of COUNT_TO_YF_PERIOD) {
    if (count <= threshold) return period;
  }
  return 'max';
}

function buildCmdTv(params: Record<string, unknown>, symbols: string[]): { cmd: string; args: string[] } {
  const args = ['--import', 'tsx', '-e', 'import("@arpabox/tradingview").then(m => m.main())', ...symbols];

  const rangeMode = params.range_mode as string;
  if (rangeMode === 'count') args.push('--period', countToYfPeriod(params.count as number));
  else if (rangeMode === 'period') args.push('--period', params.range_period as string);
  else if (rangeMode === 'dates') {
    args.push('--start', params.range_start as string);
    if (params.range_end) args.push('--end', params.range_end as string);
  }

  return { cmd: 'node', args };
}
