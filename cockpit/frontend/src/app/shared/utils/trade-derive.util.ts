import { BacktestTrade, Candle, DerivedTrade } from '../models/backtest.models';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function computeMaeMfe(
  t: BacktestTrade,
  risk: number,
  dirSign: number,
  candles: Candle[],
): { mae: number; mfe: number } {
  if (candles.length === 0 || risk <= 0) return { mae: 0, mfe: 0 };

  const tIn = new Date(t.t_in).getTime();
  const tOut = new Date(t.t_out).getTime();

  let worst = 0;
  let best = 0;
  for (const c of candles) {
    const ct = new Date(c.t).getTime();
    if (ct < tIn || ct > tOut) continue;
    // For LONG: adverse = low - entry (negative), favorable = high - entry (positive)
    // For SHORT: adverse = high - entry (positive inverted), favorable = entry - low
    const adverse = dirSign === 1 ? c.l - t.entry : t.entry - c.h;
    const favorable = dirSign === 1 ? c.h - t.entry : t.entry - c.l;
    if (adverse < worst) worst = adverse;
    if (favorable > best) best = favorable;
  }

  return {
    mae: Math.abs(worst) / risk,
    mfe: best / risk,
  };
}

export function deriveTrade(
  t: BacktestTrade,
  initialCapital: number,
  candles: Candle[],
): DerivedTrade {
  const dirSign = t.dir === 'LONG' ? 1 : -1;
  const slInitial = t.sl.length > 0 ? t.sl[0].p : 0;
  const slFinal = t.sl.length > 0 ? t.sl[t.sl.length - 1].p : 0;
  const risk = Math.abs(t.entry - slInitial);
  const lot = risk > 0 ? (initialCapital * 0.01) / risk : 0;
  const pnl = (t.exit - t.entry) * dirSign * lot;
  const rMultiple = risk > 0 ? ((t.exit - t.entry) * dirSign) / risk : 0;

  const tpInitial = t.tp.length > 0 ? t.tp[0].p : 0;
  const slCount = t.sl.length;
  const tpCount = t.tp.length;

  const { mae, mfe } = computeMaeMfe(t, risk, dirSign, candles);
  const riskPips = risk * 10000; // standard pip conversion
  // Planned R:R from TP; fallback to realized R:R from exit
  const rrRatio = tpInitial && risk > 0
    ? Math.abs(tpInitial - t.entry) / risk
    : risk > 0
      ? Math.max(0, (t.exit - t.entry) * dirSign) / risk
      : 0;

  const d = new Date(t.t_in);
  const yyyy = d.getUTCFullYear();
  const mo = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mi = String(d.getUTCMinutes()).padStart(2, '0');
  // Show date + time; if midnight, just date
  const entryDate = hh === '00' && mi === '00'
    ? `${yyyy}-${mo}-${dd}`
    : `${yyyy}-${mo}-${dd} ${hh}:${mi}`;

  const de = new Date(t.t_out);
  const eYyyy = de.getUTCFullYear();
  const eMo = String(de.getUTCMonth() + 1).padStart(2, '0');
  const eDd = String(de.getUTCDate()).padStart(2, '0');
  const eHh = String(de.getUTCHours()).padStart(2, '0');
  const eMi = String(de.getUTCMinutes()).padStart(2, '0');
  const exitDate = eHh === '00' && eMi === '00'
    ? `${eYyyy}-${eMo}-${eDd}`
    : `${eYyyy}-${eMo}-${eDd} ${eHh}:${eMi}`;

  return {
    ...t,
    pnl,
    r_multiple: rMultiple,
    sl_initial: slInitial,
    sl_final: slFinal,
    tp_initial: tpInitial,
    sl_count: slCount,
    tp_count: tpCount,
    mae,
    mfe,
    risk_pips: riskPips,
    rr_ratio: rrRatio,
    entry_date: entryDate,
    exit_date: exitDate,
    day_of_week: DAYS[d.getUTCDay()],
    cumulative_r: 0, // set in deriveTrades
    lot_size: lot,
    duration_ms: new Date(t.t_out).getTime() - new Date(t.t_in).getTime(),
  };
}

export function deriveTrades(
  trades: BacktestTrade[],
  initialCapital: number,
  candlesMap: Record<string, Candle[]> = {},
): DerivedTrade[] {
  const derived = trades.map(t =>
    deriveTrade(t, initialCapital, candlesMap[t.symbol] ?? []),
  );
  let cum = 0;
  for (const d of derived) {
    cum += d.r_multiple;
    d.cumulative_r = cum;
  }
  return derived;
}
