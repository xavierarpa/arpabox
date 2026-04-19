/** Backtest data types — Trade and BacktestResult. */
export interface SlMove {
    t: string;
    p: number;
}
export interface TpMove {
    t: string;
    p: number;
}
export interface Trade {
    direction: string;
    entryPrice: number;
    exitPrice: number | null;
    entryTime: string;
    exitTime: string;
    exitReason: string;
    sl: SlMove[];
    tp: TpMove[];
}
export interface BacktestResult {
    trades: Trade[];
    equityCurve: number[];
    initialCapital: number;
}
export declare function createTrade(partial?: Partial<Trade>): Trade;
export declare function createBacktestResult(partial?: Partial<BacktestResult>): BacktestResult;
//# sourceMappingURL=types.d.ts.map