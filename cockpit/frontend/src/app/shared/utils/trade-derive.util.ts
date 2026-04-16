import { BacktestTrade, DerivedTrade } from '../models/backtest.models';

export function deriveTrade(t: BacktestTrade, initialCapital: number): DerivedTrade {
  const dirSign = t.dir === 'LONG' ? 1 : -1;
  const slInitial = t.sl.length > 0 ? t.sl[0].p : 0;
  const slFinal = t.sl.length > 0 ? t.sl[t.sl.length - 1].p : 0;
  const risk = Math.abs(t.entry - slInitial);
  const lot = risk > 0 ? (initialCapital * 0.01) / risk : 0;
  const pnl = (t.exit - t.entry) * dirSign * lot;
  const rMultiple = risk > 0 ? ((t.exit - t.entry) * dirSign) / risk : 0;

  return {
    ...t,
    pnl,
    r_multiple: rMultiple,
    sl_initial: slInitial,
    sl_final: slFinal,
  };
}

export function deriveTrades(trades: BacktestTrade[], initialCapital: number): DerivedTrade[] {
  return trades.map(t => deriveTrade(t, initialCapital));
}
