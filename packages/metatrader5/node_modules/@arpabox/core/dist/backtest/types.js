/** Backtest data types — Trade and BacktestResult. */
export function createTrade(partial) {
    return {
        direction: '',
        entryPrice: 0,
        exitPrice: null,
        entryTime: '',
        exitTime: '',
        exitReason: '',
        sl: [],
        tp: [],
        ...partial,
    };
}
export function createBacktestResult(partial) {
    return {
        trades: [],
        equityCurve: [],
        initialCapital: 10_000,
        ...partial,
    };
}
//# sourceMappingURL=types.js.map