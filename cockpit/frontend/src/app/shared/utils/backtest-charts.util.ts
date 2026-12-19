import { BacktestTrade, DerivedTrade, BacktestSummary, StatConfig, GanttBar } from '../models/backtest.models';

const WIN_COLOR = '#22c55e';
const LOSS_COLOR = '#ef4444';
const BE_COLOR = '#666666';

function pnlClass(v: number): 'positive' | 'negative' | 'neutral' {
  return v > 0 ? 'positive' : v < 0 ? 'negative' : 'neutral';
}

function formatPnl(v: number): string {
  return v >= 0 ? `+${v.toFixed(2)}` : v.toFixed(2);
}

function tradeColor(pnl: number): string {
  return pnl > 0 ? WIN_COLOR : pnl < 0 ? LOSS_COLOR : BE_COLOR;
}

function tradeLabel(idx: number, t: DerivedTrade): string {
  return `#${idx + 1} ${t.symbol}`;
}

export function buildStatCards(s: BacktestSummary): StatConfig[] {
  const m = s.metrics;
  const ts = s.trade_stats ?? { sl_moved_to_be: 0, sl_trailed: 0 };
  const pf = typeof m.profit_factor === 'number' ? m.profit_factor.toFixed(2) : `${m.profit_factor}`;
  return [
    { value: `${m.total_trades}`, label: 'Total Trades', tooltip: 'Number of completed trades', colorClass: 'neutral' },
    { value: `${(m.win_rate * 100).toFixed(1)}%`, label: 'Win Rate', tooltip: 'Percentage of trades that ended in profit', colorClass: pnlClass(m.win_rate - 0.5) },
    { value: formatPnl(m.net_pnl), label: 'Net P&L', tooltip: 'Total profit or loss across all trades', colorClass: pnlClass(m.net_pnl) },
    { value: pf, label: 'Profit Factor', tooltip: 'Gross profit / Gross loss. Above 1.0 = profitable', colorClass: 'neutral' },
    { value: formatPnl(m.expectancy), label: 'Expectancy', tooltip: 'Average expected P&L per trade', colorClass: pnlClass(m.expectancy) },
    { value: m.kelly_fraction.toFixed(3), label: 'Kelly', tooltip: 'Kelly Criterion: optimal fraction of capital to risk per trade', colorClass: 'neutral' },
    { value: `${(m.worst_instrument_drawdown_pct ?? 0).toFixed(1)}%`, label: 'Worst DD', tooltip: 'Largest peak-to-trough decline across instruments', colorClass: 'negative' },
    { value: (m.avg_sharpe_ratio ?? 0).toFixed(2), label: 'Avg Sharpe', tooltip: 'Risk-adjusted return. Above 1.0 good, above 2.0 excellent', colorClass: 'neutral' },
    { value: `${ts.sl_moved_to_be}`, label: 'SL → BE', tooltip: 'Times the SL was moved to entry price (breakeven)', colorClass: 'neutral' },
    { value: `${ts.sl_trailed}`, label: 'SL Trailed', tooltip: 'Times the SL was trailed forward with new boxes', colorClass: 'neutral' },
  ];
}

export function buildEquityCurveData(trades: DerivedTrade[], initialCapital: number) {
  const labels = Array.from({ length: trades.length + 1 }, (_, i) => i);
  let equity = initialCapital;
  const data = [equity];
  const colors = ['#ffffff'];
  for (const t of trades) {
    equity += t.pnl;
    data.push(equity);
    colors.push(tradeColor(t.pnl));
  }
  return { labels, data, colors };
}

export function buildPnlPerTradeData(trades: DerivedTrade[]) {
  return {
    labels: trades.map((t, i) => tradeLabel(i, t)),
    data: trades.map(t => t.pnl),
    colors: trades.map(t => tradeColor(t.pnl)),
  };
}

export function buildSymbolPnlData(trades: DerivedTrade[]) {
  const map = new Map<string, number>();
  for (const t of trades) {
    map.set(t.symbol, (map.get(t.symbol) ?? 0) + t.pnl);
  }
  const sorted = [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  return {
    labels: sorted.map(([s]) => s),
    data: sorted.map(([, v]) => v),
    colors: sorted.map(([, v]) => tradeColor(v)),
  };
}

export function buildWinLossData(trades: DerivedTrade[]) {
  let wins = 0, losses = 0, be = 0;
  for (const t of trades) {
    if (t.pnl > 0) wins++;
    else if (t.pnl < 0) losses++;
    else be++;
  }
  return { wins, losses, be };
}

export function buildSymbolWinLossData(trades: DerivedTrade[]) {
  const map = new Map<string, { wins: number; losses: number }>();
  for (const t of trades) {
    if (!map.has(t.symbol)) map.set(t.symbol, { wins: 0, losses: 0 });
    const s = map.get(t.symbol)!;
    if (t.pnl > 0) s.wins++;
    else if (t.pnl < 0) s.losses++;
  }
  const sorted = [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  return {
    labels: sorted.map(([s]) => s),
    wins: sorted.map(([, v]) => v.wins),
    losses: sorted.map(([, v]) => v.losses),
  };
}

export function buildRMultipleData(trades: DerivedTrade[]) {
  return {
    labels: trades.map((t, i) => tradeLabel(i, t)),
    data: trades.map(t => t.r_multiple),
    colors: trades.map(t => tradeColor(t.pnl)),
  };
}

export function buildGanttData(trades: DerivedTrade[]): GanttBar[] {
  return trades.map((t, i) => ({
    label: tradeLabel(i, t),
    entry: t.t_in,
    exit: t.t_out,
    pnl: t.pnl,
    duration: formatDuration(t.t_in, t.t_out),
  }));
}

export function formatDuration(entryTime: string, exitTime: string): string {
  const ms = new Date(exitTime).getTime() - new Date(entryTime).getTime();
  if (ms <= 0) return '0s';

  const totalSec = Math.floor(ms / 1000);
  const units: [string, number][] = [
    ['y', 365 * 24 * 3600],
    ['mo', 30 * 24 * 3600],
    ['w', 7 * 24 * 3600],
    ['d', 24 * 3600],
    ['h', 3600],
    ['m', 60],
    ['s', 1],
  ];

  const parts: string[] = [];
  let rem = totalSec;
  for (const [label, secs] of units) {
    if (rem >= secs) {
      const count = Math.floor(rem / secs);
      parts.push(`${count}${label}`);
      rem %= secs;
    }
    if (parts.length === 2) break;
  }
  return parts.join(' ') || '0s';
}

// ── Duration chart ──────────────────────────────────────────────

export function buildDurationData(trades: BacktestTrade[]) {
  const labels = trades.map((t, i) => `#${i + 1} ${t.symbol}`);
  const data = trades.map(t => {
    const ms = new Date(t.t_out).getTime() - new Date(t.t_in).getTime();
    return Math.max(1, Math.round(ms / 60_000)); // minutes as proxy for bars
  });
  const colors = trades.map(t => {
    const pnl = t.dir === 'LONG' ? t.exit - t.entry : t.entry - t.exit;
    return tradeColor(pnl);
  });
  return { labels, data, colors };
}

// ── MAE / MFE helpers ───────────────────────────────────────────

function computeMaeMfe(t: BacktestTrade): { mae: number; mfe: number } {
  const sign = t.dir === 'LONG' ? 1 : -1;
  const risk = Math.abs(t.entry - (t.sl[0]?.p ?? t.entry)) || 1;

  // Collect all observed price extremes from SL/TP moves
  const prices = [
    ...t.sl.map(m => m.p),
    ...t.tp.map(m => m.p),
    t.exit,
  ];

  let worstExcursion = 0;
  let bestExcursion = 0;
  for (const p of prices) {
    const excursion = (p - t.entry) * sign;
    if (excursion < worstExcursion) worstExcursion = excursion;
    if (excursion > bestExcursion) bestExcursion = excursion;
  }

  return {
    mae: Math.abs(worstExcursion) / risk, // in R-multiples
    mfe: bestExcursion / risk,
  };
}

export function buildMaeMfeData(trades: BacktestTrade[]) {
  const labels = trades.map((t, i) => `#${i + 1} ${t.symbol}`);
  const mae: number[] = [];
  const mfe: number[] = [];
  for (const t of trades) {
    const mm = computeMaeMfe(t);
    mae.push(mm.mae);
    mfe.push(mm.mfe);
  }
  return { labels, mae, mfe };
}

export interface ScatterPoint {
  x: number;
  y: number;
  color: string;
  label: string;
}

export function buildMaeMfeScatterData(trades: BacktestTrade[]): ScatterPoint[] {
  return trades.map((t, i) => {
    const mm = computeMaeMfe(t);
    const pnl = t.dir === 'LONG' ? t.exit - t.entry : t.entry - t.exit;
    return {
      x: mm.mae,
      y: mm.mfe,
      color: tradeColor(pnl),
      label: `#${i + 1} ${t.symbol}`,
    };
  });
}
