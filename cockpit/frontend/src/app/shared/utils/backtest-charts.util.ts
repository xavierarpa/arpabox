import { BacktestTrade, BacktestSummary, StatConfig, GanttBar } from '../models/backtest.models';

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

function tradeLabel(idx: number, t: BacktestTrade): string {
  return `#${idx + 1} ${t.symbol}`;
}

export function buildStatCards(s: BacktestSummary): StatConfig[] {
  const m = s.metrics;
  const ts = s.trade_stats;
  return [
    { value: `${m.total_trades}`, label: 'Total Trades', tooltip: 'Number of completed trades', colorClass: 'neutral' },
    { value: `${(m.win_rate * 100).toFixed(1)}%`, label: 'Win Rate', tooltip: 'Percentage of trades that ended in profit', colorClass: pnlClass(m.win_rate - 0.5) },
    { value: formatPnl(m.net_pnl), label: 'Net P&L', tooltip: 'Total profit or loss across all trades', colorClass: pnlClass(m.net_pnl) },
    { value: m.profit_factor.toFixed(2), label: 'Profit Factor', tooltip: 'Gross profit / Gross loss. Above 1.0 = profitable', colorClass: 'neutral' },
    { value: formatPnl(m.expectancy), label: 'Expectancy', tooltip: 'Average expected P&L per trade', colorClass: pnlClass(m.expectancy) },
    { value: m.kelly_fraction.toFixed(3), label: 'Kelly', tooltip: 'Kelly Criterion: optimal fraction of capital to risk per trade', colorClass: 'neutral' },
    { value: `${(m.worst_instrument_drawdown_pct).toFixed(1)}%`, label: 'Worst DD', tooltip: 'Largest peak-to-trough decline across instruments', colorClass: 'negative' },
    { value: m.avg_sharpe_ratio.toFixed(2), label: 'Avg Sharpe', tooltip: 'Risk-adjusted return. Above 1.0 good, above 2.0 excellent', colorClass: 'neutral' },
    { value: `${formatPnl(ts.avg_r_multiple)}R`, label: 'Avg R', tooltip: 'Average P&L per trade in units of initial risk', colorClass: pnlClass(ts.avg_r_multiple) },
    { value: ts.avg_bars_held.toFixed(1), label: 'Avg Bars', tooltip: 'Average candles each trade was held open', colorClass: 'neutral' },
    { value: `${ts.sl_moved_to_be}`, label: 'SL → BE', tooltip: 'Times the SL was moved to entry price (breakeven)', colorClass: 'neutral' },
    { value: `${ts.sl_trailed}`, label: 'SL Trailed', tooltip: 'Times the SL was trailed forward with new boxes', colorClass: 'neutral' },
  ];
}

export function buildEquityCurveData(trades: BacktestTrade[], initialCapital: number) {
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

export function buildPnlPerTradeData(trades: BacktestTrade[]) {
  return {
    labels: trades.map((t, i) => tradeLabel(i, t)),
    data: trades.map(t => t.pnl),
    colors: trades.map(t => tradeColor(t.pnl)),
  };
}

export function buildSymbolPnlData(trades: BacktestTrade[]) {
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

export function buildWinLossData(trades: BacktestTrade[]) {
  let wins = 0, losses = 0, be = 0;
  for (const t of trades) {
    if (t.pnl > 0) wins++;
    else if (t.pnl < 0) losses++;
    else be++;
  }
  return { wins, losses, be };
}

export function buildSymbolWinLossData(trades: BacktestTrade[]) {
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

export function buildDurationData(trades: BacktestTrade[]) {
  return {
    labels: trades.map((t, i) => tradeLabel(i, t)),
    data: trades.map(t => t.bars_held),
    colors: trades.map(t => tradeColor(t.pnl)),
  };
}

export function buildRMultipleData(trades: BacktestTrade[]) {
  return {
    labels: trades.map((t, i) => tradeLabel(i, t)),
    data: trades.map(t => t.r_multiple),
    colors: trades.map(t => tradeColor(t.pnl)),
  };
}

export function buildMaeMfeData(trades: BacktestTrade[]) {
  return {
    labels: trades.map((t, i) => tradeLabel(i, t)),
    mfe: trades.map(t => t.mfe),
    mae: trades.map(t => t.mae),
  };
}

export function buildMaeMfeScatterData(trades: BacktestTrade[]) {
  return trades.map((t, i) => ({
    x: Math.abs(t.mae),
    y: t.mfe,
    color: tradeColor(t.pnl),
    label: `${tradeLabel(i, t)} R:${t.r_multiple}`,
  }));
}

export function buildGanttData(trades: BacktestTrade[]): GanttBar[] {
  return trades.map((t, i) => {
    const bars = t.bars_held;
    const h = Math.floor(bars / 60);
    const m = bars % 60;
    const dur = h > 0 ? `${h}h ${m}m` : `${m}m`;
    return {
      label: tradeLabel(i, t),
      entry: t.entry_time,
      exit: t.exit_time,
      pnl: t.pnl,
      duration: dur,
    };
  });
}

export function formatDuration(entryTime: string, exitTime: string): string {
  const diff = new Date(exitTime).getTime() - new Date(entryTime).getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${m}m`;
}
