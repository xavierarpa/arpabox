/** Simulator API — candle fetch + in-process strategy execution for the
 * unified `/run` flow.
 *
 *   GET  /simulator/config       form defaults (mirrors /backtest/config)
 *   POST /simulator/run          Manual mode: fetch OHLCV (Yahoo or eToro), no strategy
 *                                Bot mode: fetch OHLCV + run Pine strategy in-process
 *   POST /simulator/save-report  persist a report
 *
 * See docs/planning/BACKTEST_SIMULATOR_UNIFICATION.md.
 */

import { Hono } from 'hono';
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { parse as parseToml } from 'smol-toml';
import { CandleCache } from '@arpabox/core';
import { getSettings } from '../config.js';
import { credentialsConfigPath, loadMergedWorkspaceConfig } from '../config-files.js';
import { bridgeCall, getTerminalManager } from '../mt5/index.js';
import { createPineSimulation, resolvePineRuntimeMetadata, type PineRuntimeMetadata, type SimulationSymbolMetadata } from './pine-simulation.js';

const simulator = new Hono();

// ── GET /simulator/config ───────────────────────────────────────────────────

simulator.get('/simulator/config', (c) => {
  const s = getSettings();
  const cfg = s.arpaboxConfig as Record<string, Record<string, unknown>>;
  const bt = cfg.backtest ?? {};
  return c.json({
    defaults: {
      source: bt.source ?? 'yahoo',
      symbol: 'GOLD',
      timeframe: bt.period ?? '1H',
      count: bt.count ?? 1000,
      capital: bt.capital ?? 10_000,
      risk_pct: bt.risk_pct ?? 0.01,
      max_trades: bt.max_trades ?? 3,
      session: bt.session ?? 'always',
    },
    sources: [
      { id: 'yahoo', label: 'Yahoo Finance', enabled: true },
      { id: 'etoro', label: 'eToro API', enabled: true },
      { id: 'mt5', label: 'MetaTrader 5', enabled: true },
    ],
    timeframes: ['1m', '5m', '15m', '30m', '1H', '4H', '1D', '1W'],
    sessions: ['always', 'strict', 'extended'],
  });
});

// ── Yahoo Finance fetch (inlined from packages/tradingview/src/data.ts) ─────

const SYMBOL_MAP: Record<string, string> = {
  GOLD: 'GC=F', XAUUSD: 'GC=F', SILVER: 'SI=F', XAGUSD: 'SI=F',
  OIL: 'CL=F', WTI: 'CL=F',
  BTC: 'BTC-USD', BTCUSD: 'BTC-USD', ETH: 'ETH-USD', ETHUSD: 'ETH-USD',
  SOL: 'SOL-USD', SOLUSD: 'SOL-USD',
  EURUSD: 'EURUSD=X', GBPUSD: 'GBPUSD=X', USDJPY: 'JPY=X',
  AUDUSD: 'AUDUSD=X', USDCAD: 'CAD=X', USDCHF: 'CHF=X', NZDUSD: 'NZDUSD=X',
  SPX500: '^GSPC', US500: '^GSPC', NSDQ100: '^NDX', NAS100: '^NDX',
  DJI: '^DJI', US30: '^DJI', DAX: '^GDAXI', GER40: '^GDAXI',
};

const TF_TO_YAHOO: Record<string, { interval: string; resample4h: boolean; barsPerDay: number }> = {
  '1m':  { interval: '1m',  resample4h: false, barsPerDay: 1440 },
  '5m':  { interval: '5m',  resample4h: false, barsPerDay: 288 },
  '15m': { interval: '15m', resample4h: false, barsPerDay: 96 },
  '30m': { interval: '30m', resample4h: false, barsPerDay: 48 },
  '1H':  { interval: '1h',  resample4h: false, barsPerDay: 24 },
  '4H':  { interval: '1h',  resample4h: true,  barsPerDay: 24 },
  '1D':  { interval: '1d',  resample4h: false, barsPerDay: 1 },
  '1W':  { interval: '1wk', resample4h: false, barsPerDay: 1 / 7 },
};

interface RawCandle { t: string; o: number; h: number; l: number; c: number; v: number }

function resolveTicker(symbol: string): string {
  return SYMBOL_MAP[symbol.toUpperCase().replace(/\s+/g, '')] ?? symbol;
}

function estimateYahooPeriod(timeframe: string, count: number): string {
  const meta = TF_TO_YAHOO[timeframe];
  if (!meta) return '5y';
  const days = (count / Math.max(meta.barsPerDay, 0.001)) * 1.5;
  if (days <= 7) return '7d';
  if (days <= 60) return '60d';
  if (days <= 730) return '2y';
  return '5y';
}

function periodToStartIso(period: string): string {
  const now = new Date();
  const m = period.match(/^(\d+)([dwmy])$/i);
  if (!m) { now.setFullYear(now.getFullYear() - 5); return now.toISOString().slice(0, 10); }
  const n = Number(m[1]);
  switch (m[2].toLowerCase()) {
    case 'd': now.setDate(now.getDate() - n); break;
    case 'w': now.setDate(now.getDate() - n * 7); break;
    case 'm': now.setMonth(now.getMonth() - n); break;
    case 'y': now.setFullYear(now.getFullYear() - n); break;
  }
  return now.toISOString().slice(0, 10);
}

function resampleTo4h(rows: RawCandle[]): RawCandle[] {
  const buckets = new Map<number, RawCandle[]>();
  for (const r of rows) {
    const epoch = Math.floor(new Date(r.t).getTime() / 1000);
    const bucket = Math.floor(epoch / (4 * 3600)) * (4 * 3600);
    let arr = buckets.get(bucket);
    if (!arr) { arr = []; buckets.set(bucket, arr); }
    arr.push(r);
  }
  const out: RawCandle[] = [];
  for (const [bucket, group] of [...buckets.entries()].sort((a, b) => a[0] - b[0])) {
    out.push({
      t: new Date(bucket * 1000).toISOString(),
      o: group[0].o,
      h: Math.max(...group.map(r => r.h)),
      l: Math.min(...group.map(r => r.l)),
      c: group[group.length - 1].c,
      v: group.reduce((s, r) => s + r.v, 0),
    });
  }
  return out;
}

async function fetchYahooCandles(symbol: string, timeframe: string, count: number): Promise<RawCandle[]> {
  const meta = TF_TO_YAHOO[timeframe];
  if (!meta) throw new Error(`Unsupported timeframe: ${timeframe}`);
  const ticker = resolveTicker(symbol);

  const fetchCount = meta.resample4h ? count * 4 : count;
  const period = estimateYahooPeriod(timeframe, fetchCount);
  const period1 = Math.floor(new Date(periodToStartIso(period)).getTime() / 1000);
  // Yahoo's chart API treats a missing period2 as -1 and rejects when period1
  // is in the future or close to now. Always send an explicit period2 = now.
  const period2 = Math.floor(Date.now() / 1000);
  const params = new URLSearchParams({
    period1: String(period1),
    period2: String(period2),
    interval: meta.interval,
    includeAdjustedClose: 'true',
  });
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?${params}`;

  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`Yahoo Finance ${res.status}: ${await res.text()}`);
  const json = await res.json() as {
    chart: { result?: Array<{
      timestamp: number[];
      indicators: { quote: Array<{ open: (number | null)[]; high: (number | null)[]; low: (number | null)[]; close: (number | null)[]; volume: (number | null)[] }> };
    }>; error?: { description?: string } | null };
  };
  if (json.chart.error) throw new Error(`Yahoo Finance: ${json.chart.error.description ?? 'unknown error'}`);
  const r = json.chart.result?.[0];
  if (!r) return [];

  const ts = r.timestamp;
  const q = r.indicators.quote[0];
  const out: RawCandle[] = [];
  for (let i = 0; i < ts.length; i++) {
    if (q.open[i] == null || q.high[i] == null || q.low[i] == null || q.close[i] == null) continue;
    out.push({
      t: new Date(ts[i] * 1000).toISOString(),
      o: q.open[i] as number, h: q.high[i] as number,
      l: q.low[i] as number,  c: q.close[i] as number,
      v: q.volume[i] ?? 0,
    });
  }

  const final = meta.resample4h ? resampleTo4h(out) : out;
  return final.slice(-count);
}

// ── eToro candle fetch (cache-first, then public-api) ──────────────────────

const TF_TO_ETORO: Record<string, string> = {
  '1m':  'OneMinute',
  '5m':  'FiveMinutes',
  '15m': 'FifteenMinutes',
  '30m': 'ThirtyMinutes',
  '1H':  'OneHour',
  '4H':  'FourHours',
  '1D':  'OneDay',
  '1W':  'OneWeek',
};

const ETORO_BASE_URL = 'https://public-api.etoro.com/api/v1';

interface EtoroRawCandle {
  fromDate?: string;
  open?: number; high?: number; low?: number; close?: number;
  volume?: number | null;
}

function loadEtoroInstrumentId(symbol: string): number | null {
  const root = getSettings().workspaceRoot;
  const path = resolve(root, 'scripts/platforms/etoro/config/instruments.json');
  if (!existsSync(path)) return null;
  const payload = JSON.parse(readFileSync(path, 'utf-8')) as
    | { instruments?: Array<{ symbol?: string; alias?: string; instrument_id?: number }> }
    | Array<{ symbol?: string; alias?: string; instrument_id?: number }>;
  const list = Array.isArray(payload) ? payload : (payload.instruments ?? []);
  const wanted = symbol.toUpperCase();
  for (const entry of list) {
    const sym = String(entry.symbol ?? '').toUpperCase();
    const alias = String(entry.alias ?? '').toUpperCase();
    if ((sym === wanted || alias === wanted) && typeof entry.instrument_id === 'number') {
      return entry.instrument_id;
    }
  }
  return null;
}

/** Pull credentials for the first enabled eToro account (demo preferred). */
function loadEtoroCredentials(): { apiKey: string; userKey: string } | null {
  const root = getSettings().workspaceRoot;
  const merged = loadMergedWorkspaceConfig(root);
  const accounts = (merged.accounts ?? {}) as Record<string, Record<string, unknown>>;

  const credsPath = credentialsConfigPath(root);
  let credsAccounts: Record<string, Record<string, string>> = {};
  if (existsSync(credsPath)) {
    const credsToml = parseToml(readFileSync(credsPath, 'utf-8')) as { accounts?: Record<string, Record<string, string>> };
    credsAccounts = credsToml.accounts ?? {};
  }

  const candidates = Object.entries(accounts)
    .filter(([, acct]) => acct.platform === 'etoro' && acct.enabled !== false)
    .sort(([, a], [, b]) => {
      const aDemo = a.environment === 'demo' ? 0 : 1;
      const bDemo = b.environment === 'demo' ? 0 : 1;
      return aDemo - bDemo;
    });

  for (const [id] of candidates) {
    const secrets = credsAccounts[id] ?? {};
    if (secrets.apiKey && secrets.userKey) {
      return { apiKey: secrets.apiKey, userKey: secrets.userKey };
    }
  }
  return null;
}

async function fetchEtoroCandles(
  symbol: string,
  timeframe: string,
  count: number,
  useCache: boolean,
): Promise<RawCandle[]> {
  const etoroInterval = TF_TO_ETORO[timeframe];
  if (!etoroInterval) throw new Error(`Unsupported timeframe for eToro: ${timeframe}`);

  const root = getSettings().workspaceRoot;
  const cacheDir = resolve(root, 'logs/etoro/cache/candles');
  const cache = new CandleCache(cacheDir);

  // Try cache first.
  if (useCache) {
    const cached = cache.get(symbol, etoroInterval, count);
    if (cached) {
      return cached
        .map((r) => {
          const raw = r as EtoroRawCandle;
          return {
            t: String(raw.fromDate ?? ''),
            o: Number(raw.open ?? 0),
            h: Number(raw.high ?? 0),
            l: Number(raw.low ?? 0),
            c: Number(raw.close ?? 0),
            v: Number(raw.volume ?? 0),
          } satisfies RawCandle;
        })
        .filter((r) => r.t)
        .sort((a, b) => a.t.localeCompare(b.t));
    }
  }

  // Resolve instrument id from local config.
  const iid = loadEtoroInstrumentId(symbol);
  if (iid == null) {
    throw new Error(
      `Symbol "${symbol}" not in scripts/platforms/etoro/config/instruments.json. ` +
      `Use Yahoo source or run a backtest first to populate the cache.`,
    );
  }

  // Need credentials to call the API.
  const creds = loadEtoroCredentials();
  if (!creds) {
    throw new Error(
      `eToro credentials not configured (no enabled etoro account with apiKey/userKey). ` +
      `Use Yahoo source or run a backtest first to populate the cache.`,
    );
  }

  const url = `${ETORO_BASE_URL}/market-data/instruments/${iid}/history/candles/desc/${etoroInterval}/${count}`;
  const res = await fetch(url, {
    headers: {
      'x-request-id': randomUUID(),
      'x-api-key': creds.apiKey,
      'x-user-key': creds.userKey,
    },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`eToro API ${res.status}: ${body.slice(0, 200)}`);
  }
  const data = await res.json() as { candles?: Array<{ candles?: EtoroRawCandle[] }> };

  // Flatten nested response: {"candles":[{"candles":[...]}]}
  const rawCandles: EtoroRawCandle[] = [];
  for (const group of data.candles ?? []) {
    for (const candle of group.candles ?? []) rawCandles.push(candle);
  }
  if (rawCandles.length === 0) return [];

  // Persist to cache for next time.
  if (useCache) {
    cache.put(symbol, etoroInterval, rawCandles as unknown as Record<string, unknown>[]);
  }

  return rawCandles
    .map((raw) => ({
      t: String(raw.fromDate ?? ''),
      o: Number(raw.open ?? 0),
      h: Number(raw.high ?? 0),
      l: Number(raw.low ?? 0),
      c: Number(raw.close ?? 0),
      v: Number(raw.volume ?? 0),
    } satisfies RawCandle))
    .filter((r) => r.t)
    .sort((a, b) => a.t.localeCompare(b.t))
    .slice(-count);
}

// ── MT5 candle fetch (talks to a running EA bridge instance) ────────────────

const TF_TO_MT5: Record<string, string> = {
  '1m':  'M1',
  '5m':  'M5',
  '15m': 'M15',
  '30m': 'M30',
  '1H':  'H1',
  '4H':  'H4',
  '1D':  'D1',
  '1W':  'W1',
};

interface Mt5BridgeCandle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  tick_volume?: number;
  real_volume?: number;
}

async function fetchMt5Candles(symbol: string, timeframe: string, count: number): Promise<RawCandle[]> {
  const mt5Tf = TF_TO_MT5[timeframe];
  if (!mt5Tf) throw new Error(`Unsupported timeframe for MT5: ${timeframe}`);

  const tm = getTerminalManager();
  const instance = tm.getAllInstances().find((i) => i.status === 'running')
    ?? tm.getAllInstances()[0];
  if (!instance) {
    throw new Error(
      'No MT5 instance registered. Start an MT5 account from the Accounts page first.',
    );
  }

  const path = `/api/candles?symbol=${encodeURIComponent(symbol)}`
    + `&timeframe=${mt5Tf}&count=${count}`;
  const rows = await bridgeCall<Mt5BridgeCandle[]>(instance, path);

  return rows
    .map((r) => ({
      t: new Date(r.time * 1000).toISOString(),
      o: Number(r.open),
      h: Number(r.high),
      l: Number(r.low),
      c: Number(r.close),
      v: Number(r.real_volume ?? r.tick_volume ?? 0),
    } satisfies RawCandle))
    .sort((a, b) => a.t.localeCompare(b.t))
    .slice(-count);
}

// ── POST /simulator/run ─────────────────────────────────────────────────────
interface SimReq {
  source: string;
  symbol: string;
  strategy?: string;
  period?: string;
  count?: number;
  capital?: number;
  risk_pct?: number;
  max_trades?: number;
  session?: string;
  use_cache?: boolean;
  strategy_inputs?: Record<string, unknown>;
  symbol_metadata?: SimulationSymbolMetadata;
  pine_runtime?: PineRuntimeMetadata;
}

const SAFE_SYMBOL = /^[\w.\-/=^]+$/;
const SAFE_SCRIPT = /^[\w\-.]+\.(?:pine|js)$/;

simulator.post('/simulator/run', async (c) => {
  const req = await c.req.json<SimReq>();

  if (req.source !== 'yahoo' && req.source !== 'etoro' && req.source !== 'mt5') {
    return c.json({
      error: `Source "${req.source}" not yet supported by the in-process simulator. Use 'yahoo', 'etoro', or 'mt5'.`,
    }, 400);
  }
  if (!req.symbol || !SAFE_SYMBOL.test(req.symbol)) {
    return c.json({ error: 'Invalid or missing symbol' }, 400);
  }
  const period = req.period ?? '1H';
  if (req.source === 'yahoo' && !Object.hasOwn(TF_TO_YAHOO, period)) {
    return c.json({ error: `Invalid period: ${period}` }, 400);
  }
  if (req.source === 'etoro' && !Object.hasOwn(TF_TO_ETORO, period)) {
    return c.json({ error: `Invalid period: ${period}` }, 400);
  }
  if (req.source === 'mt5' && !Object.hasOwn(TF_TO_MT5, period)) {
    return c.json({ error: `Invalid period: ${period}` }, 400);
  }
  const count = Math.min(Math.max(req.count ?? 1000, 1), 5000);

  if (req.strategy && !SAFE_SCRIPT.test(req.strategy)) {
    return c.json({ error: `Invalid strategy file: ${req.strategy}` }, 400);
  }

  let bot: Awaited<ReturnType<typeof createPineSimulation>> | undefined;
  let pineRuntime: PineRuntimeMetadata;
  try {
    pineRuntime = resolvePineRuntimeMetadata(period, req.capital, req.pine_runtime, req.symbol_metadata);
    if (req.strategy) {
      bot = await createPineSimulation({ ...req, strategy: req.strategy, period });
    }
  } catch (error) {
    return c.json({ error: `Invalid Pine simulation: ${(error as Error).message}` }, 400);
  }

  try {
    const useCache = req.use_cache !== false;
    const candles = req.source === 'etoro'
      ? await fetchEtoroCandles(req.symbol, period, count, useCache)
      : req.source === 'mt5'
        ? await fetchMt5Candles(req.symbol, period, count)
        : await fetchYahooCandles(req.symbol, period, count);
    if (candles.length === 0) {
      return c.json({ error: `No candle data returned for ${req.symbol} (${period}).` }, 400);
    }
    candles.sort((a, b) => a.t.localeCompare(b.t));

    const initialCapital = bot?.initialCapital ?? pineRuntime.initialCapital!;

    // Manual mode: no strategy — return raw candles, empty trades/summary.
    if (!req.strategy) {
      const bars = candles.map((_, i) => ({
        index: i,
        indicators: {},
        signals: [],
        active_trades: [],
        equity: initialCapital,
      }));
      return c.json({
        candles,
        bars,
        trades: [],
        pine_runtime: pineRuntime,
        summary: {
          total_trades: 0, won: 0, lost: 0, win_rate: 0,
          pnl: 0, profit_factor: 0, max_drawdown: 0,
        },
      });
    }

    // Bot mode: run Pine strategy in-process via the TradingView adapter.
    const candleDicts = candles.map((cd) => ({
      o: cd.o, h: cd.h, l: cd.l, c: cd.c, v: cd.v, t: cd.t,
    }));
    const pineResult = bot!.runPine(candleDicts);
    const rawTrades = pineResult.trades as Array<{
      direction: number; entryPrice: number; entryBar: number;
      exitPrice: number; exitBar: number; pnl: number; slPrice: number; qty?: number; commission?: number; exitReason?: string;
      point_value?: number; risk_amount?: number;
    }>;
    const trades = rawTrades.map((t, i) => ({
      id: i + 1,
      dir: t.direction === 1 ? 'LONG' : 'SHORT',
      entry_bar: t.entryBar,
      exit_bar: t.exitBar,
      entry_price: t.entryPrice,
      exit_price: t.exitPrice,
      sl: t.slPrice,
      tp: null,
      pnl: t.pnl,
      ...(typeof t.exitReason === 'string' ? { reason: t.exitReason } : {}),
      ...(typeof t.qty === 'number' && Number.isFinite(t.qty) ? { qty: t.qty } : {}),
      ...(typeof t.commission === 'number' && Number.isFinite(t.commission) ? { commission: t.commission } : {}),
      ...(typeof t.point_value === 'number' && Number.isFinite(t.point_value) ? { point_value: t.point_value } : {}),
      ...(typeof t.risk_amount === 'number' && Number.isFinite(t.risk_amount) ? { risk_amount: t.risk_amount } : {}),
      pips: 0,
    }));

    // The runtime includes initial equity before the first candle.
    const equityCurve = pineResult.equityCurve.length === candles.length + 1
      ? pineResult.equityCurve.slice(1) : pineResult.equityCurve;
    const bars = candles.map((_, i) => ({
      index: i,
      indicators: {},
      signals: [] as Array<{ type: 'entry' | 'exit'; dir: string; price: number; trade_id: number; pnl?: number }>,
      active_trades: [] as number[],
      equity: equityCurve[i] ?? equityCurve[equityCurve.length - 1] ?? initialCapital,
    }));
    for (const t of trades) {
      if (bars[t.entry_bar]) bars[t.entry_bar].signals.push({ type: 'entry', dir: t.dir, price: t.entry_price, trade_id: t.id });
      if (t.exit_bar !== null && bars[t.exit_bar]) bars[t.exit_bar].signals.push({ type: 'exit', dir: t.dir, price: t.exit_price ?? t.entry_price, trade_id: t.id, pnl: t.pnl });
    }

    const won = trades.filter(t => t.pnl > 0).length;
    const lost = trades.filter(t => t.pnl < 0).length;
    const grossWin = trades.filter(t => t.pnl > 0).reduce((s, t) => s + t.pnl, 0);
    const grossLoss = Math.abs(trades.filter(t => t.pnl < 0).reduce((s, t) => s + t.pnl, 0));
    const totalPnl = trades.reduce((s, t) => s + t.pnl, 0);
    let peak = initialCapital, maxDd = 0;
    for (const eq of equityCurve) {
      if (eq > peak) peak = eq;
      const dd = peak > 0 ? (peak - eq) / peak : 0;
      if (dd > maxDd) maxDd = dd;
    }

    return c.json({
      candles,
      bars,
      trades,
      simulation: bot!.simulation,
      pine_runtime: bot!.pineRuntime,
      summary: {
        total_trades: trades.length,
        won,
        lost,
        win_rate: trades.length > 0 ? won / trades.length : 0,
        pnl: totalPnl,
        profit_factor: grossLoss > 0 ? grossWin / grossLoss : (grossWin > 0 ? Infinity : 0),
        max_drawdown: maxDd,
      },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return c.json({ error: `Simulation failed: ${msg}` }, 500);
  }
});

// ── POST /simulator/save-report ─────────────────────────────────────────────

interface SaveReportReq {
  /** User-provided run name; sanitized into a folder-safe id. */
  name: string;
  /** Data source / platform — becomes the top-level folder under `logs/`. */
  source?: string;
  /** Run mode — manual | bot | agent | ml. Recorded in manifest.json. */
  mode?: string;
  /** Symbol traded (per-symbol subfolder). */
  symbol?: string;
  /** Timeframe (e.g. '1H'). Recorded in manifest. */
  timeframe?: string;
  /** Bar count requested. Recorded in manifest. */
  count?: number;
  /** Pine strategy file used (Bot mode). Recorded in manifest. */
  strategy?: string;
  /** Pine strategy input overrides. Recorded in manifest. */
  strategy_inputs?: Record<string, unknown>;
  candles?: Array<{ t?: string }>;
  trades?: unknown[];
  summary?: Record<string, unknown>;
  /** Legacy field kept for backwards compatibility with old simulator page. */
  data?: Record<string, unknown>;
  capital?: number;
  /** Offline provenance and assumptions returned by /simulator/run. */
  simulation?: Record<string, unknown>;
  pine_runtime?: PineRuntimeMetadata;
}

const SAFE_RUN_ID = /^[\w.\-]+$/;
const SAFE_SOURCE = /^[a-z0-9_-]+$/;
const SAFE_MODE = /^[a-z0-9_-]+$/;
const MANIFEST_SCHEMA_VERSION = 1;

function deriveDateRange(candles: Array<{ t?: string }> | undefined): { date_start?: string; date_end?: string } {
  const first = candles?.[0]?.t;
  const last = candles?.[candles.length - 1]?.t;
  return {
    ...(typeof first === 'string' ? { date_start: first } : {}),
    ...(typeof last === 'string' ? { date_end: last } : {}),
  };
}

function sanitizeRunId(raw: string): string {
  return raw.trim().replace(/\s+/g, '_').replace(/[^\w.\-]/g, '');
}

// ── Normalization to canonical backtest report schema ───────────────────────
// Matches BacktestSummary / InstrumentSummary / BacktestTrade in
// cockpit/frontend/src/app/shared/models/backtest.models.ts.

interface SimTradeIn {
  id?: number;
  dir: string;
  entry_bar: number;
  exit_bar: number | null;
  entry_price: number;
  exit_price: number | null;
  sl?: number;
  tp?: number | null;
  pnl?: number;
  qty?: number;
  commission?: number;
  point_value?: number;
  risk_amount?: number;
  pips?: number;
  status?: string;
  reason?: string;
  sl_history?: Array<{ bar: number; price: number }>;
  tp_history?: Array<{ bar: number; price: number }>;
}

interface CanonicalTrade {
  dir: 'LONG' | 'SHORT';
  entry: number;
  exit: number;
  t_in: string;
  t_out: string;
  reason: string;
  sl: Array<{ t: string; p: number }>;
  tp: Array<{ t: string; p: number }>;
  pnl: number;
  qty?: number;
  commission?: number;
  point_value?: number;
  risk_amount?: number;
}

function tsAt(candles: Array<{ t?: string }> | undefined, bar: number, fallback: string): string {
  if (!candles || bar < 0) return fallback;
  const c = candles[Math.min(bar, candles.length - 1)];
  return (c && typeof c.t === 'string') ? c.t : fallback;
}

function normalizeTrade(t: SimTradeIn, candles: Array<{ t?: string }> | undefined): CanonicalTrade | null {
  if (t.exit_bar === null || t.exit_bar === undefined) return null; // skip open trades
  if (t.exit_price === null || t.exit_price === undefined) return null;

  const dir: 'LONG' | 'SHORT' = t.dir === 'SHORT' ? 'SHORT' : 'LONG';
  const t_in = tsAt(candles, t.entry_bar, '');
  const t_out = tsAt(candles, t.exit_bar, t_in);
  const sl = (t.sl_history ?? []).map(h => ({ t: tsAt(candles, h.bar, t_in), p: h.price }));
  const tp = (t.tp_history ?? []).map(h => ({ t: tsAt(candles, h.bar, t_in), p: h.price }));

  return {
    dir,
    entry: t.entry_price,
    exit: t.exit_price,
    t_in,
    t_out,
    reason: t.reason ?? t.status ?? 'closed',
    sl,
    tp,
    pnl: typeof t.pnl === 'number' ? t.pnl : 0,
    ...(typeof t.qty === 'number' && Number.isFinite(t.qty) ? { qty: t.qty } : {}),
    ...(typeof t.commission === 'number' && Number.isFinite(t.commission) ? { commission: t.commission } : {}),
    ...(typeof t.point_value === 'number' && Number.isFinite(t.point_value) ? { point_value: t.point_value } : {}),
    ...(typeof t.risk_amount === 'number' && Number.isFinite(t.risk_amount) ? { risk_amount: t.risk_amount } : {}),
  };
}

interface CanonicalMetrics {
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
  worst_instrument_drawdown_pct: number;
  avg_sharpe_ratio: number;
  sharpe_ratio: number;
  risk_of_ruin: number;
  kelly_fraction: number;
}

function round(n: number, d = 4): number {
  const f = 10 ** d;
  return Math.round(n * f) / f;
}

function computeMetrics(trades: CanonicalTrade[], capital: number): { metrics: CanonicalMetrics; finalEquity: number; maxDdAbs: number; maxDdPct: number } {
  const total = trades.length;
  const winsArr = trades.filter(t => t.pnl > 0);
  const lossArr = trades.filter(t => t.pnl <= 0);
  const wins = winsArr.length;
  const losses = lossArr.length;
  const totalProfit = winsArr.reduce((s, t) => s + t.pnl, 0);
  const totalLoss = Math.abs(lossArr.reduce((s, t) => s + t.pnl, 0));
  const netPnl = trades.reduce((s, t) => s + t.pnl, 0);
  const avgWin = wins ? totalProfit / wins : 0;
  const avgLoss = losses ? -totalLoss / losses : 0;
  const winRate = total ? wins / total : 0;
  const profitFactor = totalLoss > 0 ? totalProfit / totalLoss : (totalProfit > 0 ? Infinity : 0);
  const expectancy = total ? netPnl / total : 0;

  // Equity curve drawdown
  let equity = capital;
  let peak = capital;
  let maxDdAbs = 0;
  for (const t of trades) {
    equity += t.pnl;
    if (equity > peak) peak = equity;
    const dd = peak - equity;
    if (dd > maxDdAbs) maxDdAbs = dd;
  }
  const maxDdPct = peak > 0 ? (maxDdAbs / peak) * 100 : 0;

  return {
    metrics: {
      total_trades: total,
      wins,
      losses,
      win_rate: round(winRate, 4),
      avg_win: round(avgWin, 2),
      avg_loss: round(avgLoss, 2),
      profit_factor: Number.isFinite(profitFactor) ? round(profitFactor, 4) : 0,
      expectancy: round(expectancy, 2),
      max_drawdown_pct: round(maxDdPct, 2),
      max_drawdown_abs: round(maxDdAbs, 2),
      net_pnl: round(netPnl, 2),
      worst_instrument_drawdown_pct: round(maxDdPct, 2),
      avg_sharpe_ratio: 0,
      sharpe_ratio: 0,
      risk_of_ruin: 0,
      kelly_fraction: 0,
    },
    finalEquity: round(equity, 2),
    maxDdAbs: round(maxDdAbs, 2),
    maxDdPct: round(maxDdPct, 2),
  };
}

simulator.post('/simulator/save-report', async (c) => {
  const req = await c.req.json<SaveReportReq>();
  const summary = req.summary ?? req.data;
  if (!req.name || !summary) return c.json({ error: 'name and summary data required' }, 400);

  const runId = sanitizeRunId(req.name);
  if (!runId || !SAFE_RUN_ID.test(runId)) return c.json({ error: 'Invalid run name' }, 400);

  const source = (req.source ?? 'simulator').toLowerCase();
  if (!SAFE_SOURCE.test(source)) return c.json({ error: `Invalid source: ${source}` }, 400);

  const mode = (req.mode ?? (req.strategy ? 'bot' : 'manual')).toLowerCase();
  if (!SAFE_MODE.test(mode)) return c.json({ error: `Invalid mode: ${mode}` }, 400);

  const symbol = (req.symbol ?? '').trim();
  if (symbol && !SAFE_SYMBOL.test(symbol)) return c.json({ error: `Invalid symbol: ${symbol}` }, 400);

  let pineRuntime: PineRuntimeMetadata;
  try { pineRuntime = resolvePineRuntimeMetadata(req.timeframe, req.capital, req.pine_runtime); }
  catch (error) { return c.json({ error: `Invalid Pine report metadata: ${(error as Error).message}` }, 400); }

  const s = getSettings();
  const base = (s.arpaboxConfig as Record<string, Record<string, string>>).logs?.base_dir ?? 'logs';
  const runDir = resolve(s.workspaceRoot, base, source, 'backtest', runId);
  mkdirSync(runDir, { recursive: true });

  const dateRange = deriveDateRange(req.candles);
  const capital = pineRuntime.initialCapital!;

  // Normalize trades into canonical (timestamp-based) format. Open trades are skipped.
  const rawTrades = (req.trades ?? []) as SimTradeIn[];
  const canonical: CanonicalTrade[] = rawTrades
    .map(t => normalizeTrade(t, req.candles))
    .filter((t): t is CanonicalTrade => t !== null);

  const { metrics, finalEquity, maxDdAbs, maxDdPct } = computeMetrics(canonical, capital);
  const tradeStats = { sl_moved_to_be: 0, sl_trailed: 0 };
  const candleCount = Array.isArray(req.candles) ? req.candles.length : 0;

  // Top-level manifest (shared report contract — see BACKTEST_SIMULATOR_UNIFICATION.md §5.4).
  // The Logs page becomes mode-aware by reading this file.
  writeFileSync(
    resolve(runDir, 'manifest.json'),
    JSON.stringify(
      {
        kind: 'run',
        schema_version: MANIFEST_SCHEMA_VERSION,
        name: runId,
        mode,
        source,
        symbol: symbol || null,
        generated_at: new Date().toISOString(),
        params: {
          capital,
          timeframe: req.timeframe ?? null,
          count: req.count ?? null,
          strategy: req.strategy ?? null,
          strategy_inputs: req.strategy_inputs ?? null,
        },
        ...dateRange,
        ...(req.simulation ? { simulation: req.simulation } : {}),
        pine_runtime: pineRuntime,
      },
      null, 2,
    ),
    'utf-8',
  );

  // Top-level summary — canonical BacktestSummary shape consumed by Logs/Report pages.
  const topSummary = {
    instruments: symbol ? 1 : 0,
    period: req.timeframe ?? 'Simulator',
    candles: candleCount,
    initial_capital_per_instrument: capital,
    total_initial_capital: capital,
    total_final_equity: finalEquity,
    metrics: { ...metrics, max_drawdown_pct: maxDdPct, max_drawdown_abs: maxDdAbs },
    trade_stats: tradeStats,
    symbols: symbol ? [symbol] : [],
    capital,
    pine_runtime: pineRuntime,
    ...dateRange,
  };
  writeFileSync(resolve(runDir, 'summary.json'), JSON.stringify(topSummary, null, 2), 'utf-8');

  // Per-symbol artifacts (consumed by Logs page trade viewer + report views)
  if (symbol) {
    const symDir = resolve(runDir, symbol);
    mkdirSync(symDir, { recursive: true });
    writeFileSync(resolve(symDir, 'pine_runtime.json'), JSON.stringify(pineRuntime, null, 2), 'utf-8');
    if (req.candles) {
      writeFileSync(resolve(symDir, 'candles.json'), JSON.stringify(req.candles), 'utf-8');
    }
    // trades.jsonl — line-delimited canonical format consumed by /trades endpoint.
    const jsonl = canonical.map(t => JSON.stringify(t)).join('\n');
    writeFileSync(resolve(symDir, 'trades.jsonl'), jsonl + (jsonl ? '\n' : ''), 'utf-8');

    // Per-instrument summary — InstrumentSummary shape.
    const instSummary = {
      metrics,
      initial_capital: capital,
      final_equity: finalEquity,
      trade_stats: tradeStats,
      pine_runtime: pineRuntime,
      ...(req.simulation ? { simulation: req.simulation } : {}),
    };
    writeFileSync(resolve(symDir, 'summary.json'), JSON.stringify(instSummary, null, 2), 'utf-8');
  }

  return c.json({ status: 'saved', platform: source, run_id: runId, path: runDir });
});

export default simulator;
