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
export declare function calculateLotSize(capital: number, entryPrice: number, slPrice: number, pointValue: number, riskPct?: number): number;
//# sourceMappingURL=risk.d.ts.map