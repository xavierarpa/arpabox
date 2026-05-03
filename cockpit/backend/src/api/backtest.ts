/** Backtest API — config defaults, symbols, scripts, and execution. */

import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { getSettings } from '../config.js';
import { emitAlert } from '../alerts/index.js';

const backtest = new Hono();

// ── Constants ───────────────────────────────────────────────────────────────

const TIMEFRAME_MAP: Record<string, string> = {
  '1m': 'OneMinute', '5m': 'FiveMinutes', '15m': 'FifteenMinutes',
  '30m': 'ThirtyMinutes', '1H': 'OneHour', '4H': 'FourHours',
  '1D': 'OneDay', '1W': 'OneWeek',
};

const SOURCES = new Set(['etoro', 'yahoo', 'mt5']);

/**
 * Mapping from `source` to the `@arpabox/<package>` whose `main()` exposes
 * the `backtest` Commander sub-command. The cockpit spawns from
 * `cockpit/backend` (where `node_modules` resolves these packages) and
 * passes the workspace root via `ARPABOX_LOG_ROOT` so the child writes
 * reports to `<workspaceRoot>/logs/<platform>/backtest/<runId>/`.
 */
const SOURCE_PACKAGE: Record<string, string> = {
  etoro: '@arpabox/etoro',
  yahoo: '@arpabox/tradingview',
  mt5: '@arpabox/metatrader5',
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
const SAFE_SCRIPT = /^[\w./-]+\.js$/;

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

function safeScriptPath(rel: string): boolean {
  return SAFE_SCRIPT.test(rel) && !rel.includes('..') && !rel.includes('\\') && !rel.startsWith('/');
}

function walkJs(dir: string, acc: string[] = [], prefix = ''): string[] {
  if (!existsSync(dir)) return acc;
  for (const item of readdirSync(dir)) {
    if (item.startsWith('__')) continue;
    const full = resolve(dir, item);
    const rel = prefix ? `${prefix}/${item}` : item;
    if (statSync(full).isDirectory()) walkJs(full, acc, rel);
    else if (item.endsWith('.js')) acc.push(rel);
  }
  return acc;
}

function readPineDeclKind(file: string): string | null {
  try {
    const source = readFileSync(file, 'utf-8');
    const match = /PINE_DECL_KIND\s*=\s*["'](strategy|indicator|library)["']/.exec(source);
    return match?.[1] ?? null;
  } catch {
    return null;
  }
}

function listStrategyScripts(root: string): string[] {
  const jsDir = resolve(root, 'scripts/pines/js');
  return walkJs(jsDir)
    .filter(rel => rel !== 'pine-runtime.js')
    .filter(rel => !rel.includes('/'))
    .filter(rel => safeScriptPath(rel))
    .filter(rel => readPineDeclKind(resolve(jsDir, rel)) === 'strategy')
    .sort();
}

function validateStrategyScript(root: string, strategy?: string): string | null {
  if (!strategy) return null;
  if (!safeScriptPath(strategy)) return `Invalid script: ${strategy}`;
  const scripts = new Set(listStrategyScripts(root));
  if (!scripts.has(strategy)) return `Strategy script is not available: ${strategy}`;
  return null;
}

/**
 * Spawn cwd for the platform CLI processes. The cockpit/backend folder owns
 * the `node_modules` that resolves `@arpabox/*` packages, so spawning from
 * here keeps `import("@arpabox/<pkg>")` working regardless of the host OS
 * or workspace layout. The child still writes reports to the workspace via
 * `ARPABOX_LOG_ROOT`.
 */
function backendCwd(): string {
  return resolve(getSettings().workspaceRoot, 'cockpit', 'backend');
}

// ── Endpoints ───────────────────────────────────────────────────────────────

backtest.get('/backtest/config', (c) => {
  const s = getSettings();
  const cfg = s.arpaboxConfig as Record<string, Record<string, unknown>>;
  const root = s.workspaceRoot;
  const bt = cfg.backtest ?? {};

  // All three TS adapters are now in place; eToro requires API credentials,
  // MT5 requires the Python bridge running on localhost:8510. The defaults
  // below come from arpabox.toml; no fallback is needed since every source
  // is enabled.
  const ENABLED_SOURCES = new Set(['yahoo', 'etoro', 'mt5']);
  const requestedSource = (bt.source as string) ?? 'yahoo';
  const effectiveSource = ENABLED_SOURCES.has(requestedSource) ? requestedSource : 'yahoo';
  if (effectiveSource !== requestedSource) {
    console.warn(
      `[backtest/config] arpabox.toml default source "${requestedSource}" is not a known source; falling back to "yahoo".`,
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

  const scripts = listStrategyScripts(root);

  const sessions = [
    { value: 'always', label: 'Always — no filter, 24/7' },
    { value: 'strict', label: 'Strict — London 09-10 + NY 15:30-16:30 UTC' },
    { value: 'extended', label: 'Extended — London 07-11 + NY 13:30-18 UTC' },
  ];

  return c.json({
    defaults, sources: [
      { id: 'etoro', label: 'eToro API', enabled: true },
      { id: 'yahoo', label: 'Yahoo Finance', enabled: true },
      { id: 'mt5', label: 'MetaTrader 5', enabled: true },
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
  if (req.session && !SESSIONS.has(req.session)) return c.json({ error: `Invalid session: ${req.session}` }, 400);
  const period = req.period ?? '1m';
  if (!(period in TIMEFRAME_MAP)) return c.json({ error: `Invalid period: ${period}` }, 400);

  // Only Yahoo/TradingView has a working TS backtest runner
  // (legacy guard removed — eToro and MT5 are now wired through their own
  // packages.)

  const s = getSettings();
  const root = s.workspaceRoot;
  const strategyError = validateStrategyScript(root, req.strategy);
  if (strategyError) return c.json({ error: strategyError }, 400);
  const cwd = backendCwd();

  const cmd = buildCmd(req, root);

  return new Promise<Response>((resolveP) => {
    execFile('node', cmd, {
      cwd,
      env: { ...process.env, ARPABOX_LOG_ROOT: root },
      timeout: 600_000,
      maxBuffer: 50 * 1024 * 1024,
    }, (err, stdout, stderr) => {
      const exitCode = err ? (err as NodeJS.ErrnoException & { code?: number }).code === 'ETIMEDOUT' ? 504 : 1 : 0;
      if (exitCode === 504) { resolveP(c.json({ error: 'Backtest timed out (600s)' }, 504)); return; }
      // Parse the tagged runId line emitted by the platform backtester.
      const match = /\[arpabox\]\s+runId=(\S+)\s+platform=(\S+)/.exec(stdout);
      const runId = match?.[1] ?? null;
      const platform = match?.[2] ?? req.source;
      resolveP(c.json({ exit_code: exitCode, runId, platform, stdout, stderr }));
    });
  });
});

function buildCmd(req: BacktestRunReq, _root: string): string[] {
  const period = resolvePeriod(req.period ?? '1m');
  const pkg = SOURCE_PACKAGE[req.source] ?? SOURCE_PACKAGE.yahoo;

  const cmd = [
    '--import', 'tsx', '-e',
    `import("${pkg}").then(m => m.main())`,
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

// ── Async run lifecycle (start / stream / cancel / status) ─────────────────

interface RunSession {
  runId: string;
  platform: string;
  child: ChildProcess;
  startedAt: number;
  stdoutBuf: string;
  stderrBuf: string;
  /** Latest progress reported by the child, parsed from `[arpabox] progress=N/T`. */
  progress: { current: number; total: number } | null;
  /** Set once the child has exited. */
  exit: { code: number; cancelled: boolean } | null;
  /** Listeners attached by /stream subscribers. Cleared on session pruning. */
  listeners: Set<(evt: RunStreamEvent) => void>;
}

type RunStreamEvent =
  | { type: 'log';       stream: 'stdout' | 'stderr'; line: string }
  | { type: 'progress';  current: number; total: number; symbol?: string }
  | { type: 'done';      exitCode: number; cancelled: boolean };

/**
 * In-memory map of active runs. Sessions are kept for 10 minutes after exit
 * so a late-attaching SSE client can still replay the buffered output.
 */
const RUN_SESSIONS = new Map<string, RunSession>();
const SESSION_TTL_MS = 10 * 60 * 1000;

function pruneExpiredSessions(): void {
  const now = Date.now();
  for (const [id, sess] of RUN_SESSIONS) {
    if (sess.exit && now - sess.startedAt > SESSION_TTL_MS) {
      RUN_SESSIONS.delete(id);
    }
  }
}

function generateRunId(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
}

/** Append `chunk` to `buf`, emit completed lines via `onLine`, return remaining tail. */
function emitLines(buf: string, chunk: string, onLine: (line: string) => void): string {
  const merged = buf + chunk;
  const parts = merged.split(/\r?\n/);
  const tail = parts.pop() ?? '';
  for (const line of parts) onLine(line);
  return tail;
}

function broadcast(sess: RunSession, evt: RunStreamEvent): void {
  for (const fn of sess.listeners) {
    try { fn(evt); } catch { /* ignore listener errors */ }
  }
}

backtest.post('/backtest/run/start', async (c) => {
  pruneExpiredSessions();

  const req = await c.req.json<BacktestRunReq>();
  if (!SOURCES.has(req.source)) return c.json({ error: `Invalid source: ${req.source}` }, 400);
  for (const sym of req.symbols ?? []) {
    if (!SAFE_SYMBOL.test(sym)) return c.json({ error: `Invalid symbol: ${sym}` }, 400);
  }
  if (req.session && !SESSIONS.has(req.session)) {
    return c.json({ error: `Invalid session: ${req.session}` }, 400);
  }
  const period = req.period ?? '1m';
  if (!(period in TIMEFRAME_MAP)) {
    return c.json({ error: `Invalid period: ${period}` }, 400);
  }

  if (req.source !== 'yahoo' && req.source !== 'etoro' && req.source !== 'mt5') {
    // Defensive: validated by SOURCES above, kept as type-narrow check.
    return c.json({ error: `Invalid source: ${req.source}` }, 400);
  }

  const s = getSettings();
  const strategyError = validateStrategyScript(s.workspaceRoot, req.strategy);
  if (strategyError) return c.json({ error: strategyError }, 400);
  const cwd = backendCwd();
  const cmd = buildCmd(req, s.workspaceRoot);
  const runId = generateRunId();

  const child = spawn('node', cmd, {
    cwd,
    env: {
      ...process.env,
      ARPABOX_RUN_ID: runId,
      ARPABOX_LOG_ROOT: s.workspaceRoot,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const sess: RunSession = {
    runId, platform: req.source === 'yahoo' ? 'tradingview' : req.source, child,
    startedAt: Date.now(),
    stdoutBuf: '', stderrBuf: '',
    progress: null, exit: null,
    listeners: new Set(),
  };
  RUN_SESSIONS.set(runId, sess);

  void emitAlert({
    eventDefId: 'run.started',
    title: `Backtest started · ${sess.platform}`,
    message: `Run ${runId} on ${req.source} (${req.period ?? '?'})`,
    payload: { runId, platform: sess.platform, source: req.source },
    eventUid: `run-started-${runId}`,
  });

  child.stdout?.setEncoding('utf-8');
  child.stderr?.setEncoding('utf-8');

  child.stdout?.on('data', (chunk: string) => {
    sess.stdoutBuf = emitLines(sess.stdoutBuf, chunk, (line) => {
      broadcast(sess, { type: 'log', stream: 'stdout', line });
      const m = /\[arpabox\]\s+progress=(\d+)\/(\d+)(?:\s+symbol=(\S+))?/.exec(line);
      if (m) {
        const current = Number(m[1]);
        const total = Number(m[2]);
        sess.progress = { current, total };
        broadcast(sess, { type: 'progress', current, total, symbol: m[3] });
      }
    });
  });

  child.stderr?.on('data', (chunk: string) => {
    sess.stderrBuf = emitLines(sess.stderrBuf, chunk, (line) => {
      broadcast(sess, { type: 'log', stream: 'stderr', line });
    });
  });

  child.on('exit', (code, signal) => {
    // Drain trailing partials (no newline at EOF).
    if (sess.stdoutBuf) { broadcast(sess, { type: 'log', stream: 'stdout', line: sess.stdoutBuf }); sess.stdoutBuf = ''; }
    if (sess.stderrBuf) { broadcast(sess, { type: 'log', stream: 'stderr', line: sess.stderrBuf }); sess.stderrBuf = ''; }
    const cancelled = signal === 'SIGTERM' || signal === 'SIGKILL';
    const exitCode = cancelled ? 130 : (code ?? 1);
    sess.exit = { code: exitCode, cancelled };
    broadcast(sess, { type: 'done', exitCode, cancelled });
    if (cancelled || exitCode !== 0) {
      void emitAlert({
        eventDefId: 'run.failed',
        title: `Backtest failed · ${sess.platform}`,
        message: cancelled ? `Run ${runId} cancelled.` : `Run ${runId} exited with code ${exitCode}.`,
        payload: { runId, platform: sess.platform, exitCode, cancelled },
        eventUid: `run-failed-${runId}`,
      });
    } else {
      void emitAlert({
        eventDefId: 'run.finished',
        title: `Backtest finished · ${sess.platform}`,
        message: `Run ${runId} completed successfully.`,
        payload: { runId, platform: sess.platform },
        eventUid: `run-finished-${runId}`,
      });
    }
  });

  child.on('error', (err) => {
    sess.stderrBuf = '';
    broadcast(sess, { type: 'log', stream: 'stderr', line: `spawn error: ${err.message}` });
    sess.exit = { code: 1, cancelled: false };
    broadcast(sess, { type: 'done', exitCode: 1, cancelled: false });
  });

  return c.json({ runId, platform: sess.platform });
});

backtest.get('/backtest/run/:runId/stream', (c) => {
  const runId = c.req.param('runId');
  const sess = RUN_SESSIONS.get(runId);
  if (!sess) return c.json({ error: `Unknown runId: ${runId}` }, 404);

  return streamSSE(c, async (stream) => {
    let closed = false;
    const send = async (evt: RunStreamEvent) => {
      if (closed) return;
      try {
        await stream.writeSSE({ event: evt.type, data: JSON.stringify(evt) });
      } catch {
        closed = true;
      }
    };

    const listener = (evt: RunStreamEvent) => { void send(evt); };
    sess.listeners.add(listener);

    // If the session already finished, replay buffered state and end.
    if (sess.exit) {
      if (sess.progress) {
        await send({ type: 'progress', current: sess.progress.current, total: sess.progress.total });
      }
      await send({ type: 'done', exitCode: sess.exit.code, cancelled: sess.exit.cancelled });
      sess.listeners.delete(listener);
      return;
    }

    if (sess.progress) {
      await send({ type: 'progress', current: sess.progress.current, total: sess.progress.total });
    }

    // Keep the stream open until the child finishes (a 'done' event closes it).
    await new Promise<void>((resolveP) => {
      const closer = (evt: RunStreamEvent) => {
        if (evt.type === 'done') {
          sess.listeners.delete(closer);
          resolveP();
        }
      };
      sess.listeners.add(closer);
      stream.onAbort(() => {
        closed = true;
        sess.listeners.delete(listener);
        sess.listeners.delete(closer);
        resolveP();
      });
    });

    sess.listeners.delete(listener);
  });
});

backtest.post('/backtest/run/:runId/cancel', (c) => {
  const runId = c.req.param('runId');
  const sess = RUN_SESSIONS.get(runId);
  if (!sess) return c.json({ error: `Unknown runId: ${runId}` }, 404);
  if (sess.exit) return c.json({ ok: true, alreadyExited: true });
  try { sess.child.kill('SIGTERM'); } catch { /* best effort */ }
  return c.json({ ok: true });
});

backtest.get('/backtest/run/:runId', (c) => {
  const runId = c.req.param('runId');
  const sess = RUN_SESSIONS.get(runId);
  if (!sess) return c.json({ error: `Unknown runId: ${runId}` }, 404);
  return c.json({
    runId: sess.runId,
    platform: sess.platform,
    progress: sess.progress,
    exit: sess.exit,
    startedAt: sess.startedAt,
  });
});

export default backtest;
