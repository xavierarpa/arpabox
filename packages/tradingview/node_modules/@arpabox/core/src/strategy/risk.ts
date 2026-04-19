/** Risk sizing — lot-size calculation and fragmented entries. */

export type LimitOrderType = 'BUY_LIMIT' | 'SELL_LIMIT';

export interface FragmentedOrder {
  level: number;
  sl: number;
  lot: number;
  orderType: LimitOrderType;
}

/**
 * Calculate position size so that the SL distance equals `riskPct` of `capital`.
 * Returns lot size rounded to 2 decimals.
 */
export function calculateLotSize(
  capital: number,
  entryPrice: number,
  slPrice: number,
  pointValue: number,
  riskPct: number = 0.01,
): number {
  const slPoints = Math.abs(entryPrice - slPrice);
  if (slPoints === 0 || pointValue === 0) return 0;
  const riskAmount = capital * riskPct;
  return Math.round((riskAmount / (slPoints * pointValue)) * 100) / 100;
}
