/** Backtest API — config defaults, symbols, scripts, and execution. */

import { Hono } from 'hono';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFile } from 'node:child_process';
import { getSettings } from '../config.js';

const backtest = new Hono();

// ── Constants ───────────────────────────────────────────────────────────────

const TIMEFRAME_MAP: Record<string, string> = {
  '1m': 'OneMinute', '5m': 'FiveMinutes', '15m': 'FifteenMinutes',
  '30m': 'ThirtyMinutes', '1H': 'OneHour', '4H': 'FourHours',
  '1D': 'OneDay', '1W': 'OneWeek',
};

const SOURCES = new Set(['etoro', 'yahoo', 'mt5']);

const SOURCE_CWD: Record<string, string> = {
  etoro: 'scripts/platforms/etoro',
  yahoo: 'scripts/platforms/tradingview',
  mt5: 'scripts/platforms/metatrader5',
};

const RANGE_CAPABILITIES: Record<string, string[]> = {
  etoro: ['count'], yahoo: ['count', 'period', 'dates'], mt5: ['count', 'dates'],
};

const SESSIONS = new Set(['always', 'strict', 'extended']);

const YAHOO_SYMBOLS = [
  { symbol: 'GOLD', label: 'GOLD (GC=F)', group: 'Commodities' },
  { symbol: 'XAUUSD', label: 'XAUUSD (GC=F)', group: 'Commodities' },
  { symbol: 'BTC', label: 'BTC (BTC-USD)', group: 'Crypto' },
  { symbol: 'ETH', label: 'ETH (ETH-USD)', group: 'Crypto' },
  { symbol: 'SOL', label: 'SOL (SOL-USD)', group: 'Crypto' },
  { symbol: 'EURUSD', label: 'EURUSD (EURUSD=X)', group: 'Forex' },
  { symbol: 'GBPUSD', label: 'GBPUSD (GBPUSD=X)', group: 'Forex' },
  { symbol: 'USDJPY', label: 'USDJPY (USDJPY=X)', group: 'Forex' },
  { symbol: 'SPX500', label: 'SPX500 (^GSPC)', group: 'Indices' },
  { symbol: 'NSDQ100', label: 'NSDQ100 (^NDX)', group: 'Indices' },
  { symbol: 'DJI', label: 'DJI (^DJI)', group: 'Indices' },
  { symbol: 'AAPL', label: 'AAPL', group: 'Stocks' },
  { symbol: 'TSLA', label: 'TSLA', group: 'Stocks' },
  { symbol: 'NVDA', label: 'NVDA', group: 'Stocks' },
  { symbol: 'MSFT', label: 'MSFT', group: 'Stocks' },
  { symbol: 'AMZN', label: 'AMZN', group: 'Stocks' },
  { symbol: 'META', label: 'META', group: 'Stocks' },
  { symbol: 'GOOG', label: 'GOOG', group: 'Stocks' },
];

const SAFE_SYMBOL = /^[\w.\-/]+$/;
const SAFE_SCRIPT = /^[\w\-.]+\.js$/;

// ── Helpers ─────────────────────────────────────────────────────────────────

function loadInstruments(path: string): Array<{ symbol: string; label: string; group: string }> {
  if (!existsSync(path)) return [];
  const data = JSON.parse(readFileSync(path, 'utf-8'));
  return (data.instruments ?? []).map((inst: Record<string, string>) => {
    const alias = inst.alias ?? '';
    const label = alias ? `${inst.symbol} (${alias})` : inst.symbol;
    return { symbol: inst.symbol, label, group: inst.type ?? '' };
  });
}

function resolvePeriod(tv: string): string {
  return TIMEFRAME_MAP[tv] ?? 'OneMinute';
}

// ── Endpoints ───────────────────────────────────────────────────────────────

backtest.get('/backtest/config', (c) => {
  const s = getSettings();
  const cfg = s.arpaboxConfig as Record<string, Record<string, unknown>>;
  const root = s.workspaceRoot;
  const bt = cfg.backtest ?? {};

  // Only "yahoo" is supported in the TS runtime today (eToro/MT5 ports pending).
  // If the configured default points to a disabled source, fall back to yahoo
  // so the form always opens on something that actually runs.
  const ENABLED_SOURCES = new Set(['yahoo']);
  const requestedSource = (bt.source as string) ?? 'yahoo';
  const effectiveSource = ENABLED_SOURCES.has(requestedSource) ? requestedSource : 'yahoo';
  if (effectiveSource !== requestedSource) {
    console.warn(
      `[backtest/config] arpabox.toml default source "${requestedSource}" is not enabled in the TS runtime; falling back to "yahoo".`,
    );
  }

  const defaults: Record<string, unknown> = {
    source: effectiveSource, symbols: bt.symbols ?? ['GOLD.24-7'],
    period: bt.period ?? '1m', count: bt.count ?? 1000,
    range_mode: bt.range_mode ?? 'count', range_period: bt.range_period ?? '1y',
    range_start: bt.range_start ?? '', range_end: bt.range_end ?? '',
    capital: bt.capital ?? 10_000, risk_pct: bt.risk_pct ?? 0.01,
    max_trades: bt.max_trades ?? 3, session: bt.session ?? 'always',
    use_cache: bt.use_cache ?? true,
  };

  const symbols: Record<string, unknown[]> = {
    etoro: loadInstruments(resolve(root, 'scripts/platforms/etoro/config/instruments.json')),
    yahoo: YAHOO_SYMBOLS,
    mt5: loadInstruments(resolve(root, 'scripts/platforms/metatrader5/config/instruments.json')),
  };

  const jsDir = resolve(root, 'scripts/pines/js');
  let scripts: string[] = [];
  if (existsSync(jsDir)) {
    scripts = readdirSync(jsDir).filter(f => f.endsWith('.js') && !f.startsWith('__')).sort();
  }

  const sessions = [
    { value: 'always', label: 'Always — no filter, 24/7' },
    { value: 'strict', label: 'Strict — London 09-10 + NY 15:30-16:30 UTC' },
    { value: 'extended', label: 'Extended — London 07-11 + NY 13:30-18 UTC' },
  ];

  return c.json({
    defaults, sources: [
      { id: 'etoro', label: 'eToro API (not implemented)', enabled: false },
      { id: 'yahoo', label: 'Yahoo Finance', enabled: true },
      { id: 'mt5', label: 'MetaTrader 5 (not implemented)', enabled: false },
    ],
    symbols, scripts, timeframes: Object.keys(TIMEFRAME_MAP), sessions,
    range_capabilities: RANGE_CAPABILITIES,
    range_periods: ['1d', '5d', '1mo', '3mo', '6mo', '1y', '2y', '5y', 'max'],
  });
});

interface BacktestRunReq {
  source: string; symbols: string[]; strategy?: string; period?: string;
  range_mode?: string; count?: number; range_period?: string;
  range_start?: string; range_end?: string;
  capital?: number; risk_pct?: number; max_trades?: number;
  session?: string; use_cache?: boolean;
}

backtest.post('/backtest/run', async (c) => {
  const req = await c.req.json<BacktestRunReq>();
  if (!SOURCES.has(req.source)) return c.json({ error: `Invalid source: ${req.source}` }, 400);
  for (const sym of req.symbols ?? []) { if (!SAFE_SYMBOL.test(sym)) return c.json({ error: `Invalid symbol: ${sym}` }, 400); }
  if (req.strategy && !SAFE_SCRIPT.test(req.strategy)) return c.json({ error: `Invalid script: ${req.strategy}` }, 400);
  if (req.session && !SESSIONS.has(req.session)) return c.json({ error: `Invalid session: ${req.session}` }, 400);
  const period = req.period ?? '1m';
  if (!(period in TIMEFRAME_MAP)) return c.json({ error: `Invalid period: ${period}` }, 400);

  // Only Yahoo/TradingView has a working TS backtest runner
  if (req.source !== 'yahoo') {
    return c.json({
      exit_code: 1, runId: null, platform: req.source, stdout: '',
      stderr: `Backtest for source "${req.source}" is not yet available in the TypeScript runtime. Use the "Yahoo Finance" source — eToro and MT5 are pending TypeScript port (see TODO.md).`,
    });
  }

  const s = getSettings();
  const root = s.workspaceRoot;
  const cwd = resolve(root, SOURCE_CWD[req.source] ?? SOURCE_CWD.yahoo);

  const cmd = buildCmd(req, root);

  return new Promise<Response>((resolveP) => {
    execFile('node', cmd, { cwd, timeout: 600_000, maxBuffer: 50 * 1024 * 1024 }, (err, stdout, stderr) => {
      const exitCode = err ? (err as NodeJS.ErrnoException & { code?: number }).code === 'ETIMEDOUT' ? 504 : 1 : 0;
      if (exitCode === 504) { resolveP(c.json({ error: 'Backtest timed out (600s)' }, 504)); return; }
      // Parse the tagged runId line emitted by backtester.ts
      const match = /\[arpabox\]\s+runId=(\S+)\s+platform=(\S+)/.exec(stdout);
      const runId = match?.[1] ?? null;
      const platform = match?.[2] ?? 'tradingview';
      resolveP(c.json({ exit_code: exitCode, runId, platform, stdout, stderr }));
    });
  });
});

function buildCmd(req: BacktestRunReq, _root: string): string[] {
  const period = resolvePeriod(req.period ?? '1m');

  // Yahoo → TradingView Commander CLI via main()
  const cmd = [
    '--import', 'tsx', '-e',
    'import("@arpabox/tradingview").then(m => m.main())',
    'backtest',
    ...(req.symbols ?? []),
    '--period', period,
    '--capital', String(req.capital ?? 10_000),
    '--risk-pct', String(req.risk_pct ?? 0.01),
    '--max-trades', String(req.max_trades ?? 3),
    '--session', req.session ?? 'always',
  ];

  const mode = req.range_mode ?? 'count';
  if (mode === 'count') cmd.push('--count', String(req.count ?? 1000));
  else if (mode === 'period') cmd.push('--range-period', req.range_period ?? '1y');
  else if (mode === 'dates') {
    if (req.range_start) cmd.push('--from', req.range_start);
    if (req.range_end) cmd.push('--to', req.range_end);
  }

  if (req.use_cache === false) cmd.push('--no-cache');
  if (req.strategy) cmd.push('--strategy', req.strategy);

  return cmd;
}

export default backtest;
