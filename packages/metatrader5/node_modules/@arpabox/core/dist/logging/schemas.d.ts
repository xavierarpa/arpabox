/** Structured log schemas — mirrors Python Pydantic schemas from logging_arpa. */
export interface AnalysisLog {
    ts: string;
    instrument: string;
    timeframe: string;
    trend: string;
    ma500: number;
    lastClose: number;
    boxPhase?: string;
    boxTop?: number;
    boxBottom?: number;
    boxMid50?: number;
    sessionActive: boolean;
}
export interface SignalLog {
    ts: string;
    instrument: string;
    signalType: string;
    direction: string;
    entryPrice: number;
    slPrice: number;
    boxTop: number;
    boxBottom: number;
    lot: number;
    fragmented: boolean;
}
export interface OrderLog {
    ts: string;
    instrument: string;
    action: string;
    orderType: string;
    price: number;
    lot: number;
    orderId?: string;
    details: Record<string, unknown>;
}
export interface PositionLog {
    ts: string;
    instrument: string;
    action: string;
    entryPrice: number;
    currentSl: number;
    newSl?: number;
    pnl?: number;
    exitReason?: string;
}
export interface StateLog {
    ts: string;
    cycle: number;
    environment: string;
    capital: number;
    openPositions: number;
    dailyTrades: number;
    dailyPnl: number;
    paused: boolean;
    pauseReason?: string;
}
export interface ErrorLog {
    ts: string;
    module: string;
    errorType: string;
    message: string;
    details: Record<string, unknown>;
}
//# sourceMappingURL=schemas.d.ts.map