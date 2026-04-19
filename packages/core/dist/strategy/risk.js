/** Risk sizing — lot-size calculation and fragmented entries. */
/**
 * Calculate position size so that the SL distance equals `riskPct` of `capital`.
 * Returns lot size rounded to 2 decimals.
 */
export function calculateLotSize(capital, entryPrice, slPrice, pointValue, riskPct = 0.01) {
    const slPoints = Math.abs(entryPrice - slPrice);
    if (slPoints === 0 || pointValue === 0)
        return 0;
    const riskAmount = capital * riskPct;
    return Math.round((riskAmount / (slPoints * pointValue)) * 100) / 100;
}
//# sourceMappingURL=risk.js.map