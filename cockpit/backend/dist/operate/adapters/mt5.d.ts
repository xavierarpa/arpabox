import type { BrokerCapabilities, BrokerClosedTrade, BrokerPosition, Candle, ClosePositionRequest, OrderRequest, OrderResult, OrderRouter, QuoteSource, SizingContext, TickListener, Timeframe } from '../types.js';
export declare class Mt5QuoteSource implements QuoteSource {
    private readonly accountId;
    private readonly listeners;
    private readonly lastTimes;
    private symbols;
    private timer;
    private polling;
    private stopped;
    constructor(accountId: string);
    getCandles(symbol: string, timeframe: Timeframe, count: number): Promise<Candle[]>;
    start(symbols: string[]): Promise<void>;
    stop(): Promise<void>;
    onTick(listener: TickListener): () => void;
    isHealthy(): boolean;
    getLastTickAt(): number;
    private poll;
    private pollOnce;
}
export declare class Mt5OrderRouter implements OrderRouter {
    private readonly accountId;
    private readonly magic;
    private readonly startedAt;
    private readonly slippagePoints;
    private readonly prefix;
    private readonly clientIds;
    private readonly identity;
    constructor(accountId: string, magic: number, sessionId: string, startedAt: string, expectedIdentity?: {
        login: number;
        server: string;
    }, slippagePoints?: number);
    getIdentity(): {
        login: number;
        server: string;
    };
    private instance;
    private owns;
    private ownership;
    getCapabilities(verifyClock?: boolean): Promise<BrokerCapabilities>;
    private assertCapabilities;
    getPositions(): Promise<BrokerPosition[]>;
    openOrder(request: OrderRequest): Promise<OrderResult>;
    private ownedPosition;
    modifyStop(ticket: string, symbol: string, stop: number, takeProfit?: number | null, riskPct?: number): Promise<void>;
    closePosition(request: ClosePositionRequest): Promise<OrderResult>;
    flatten(): Promise<{
        closed: number;
        failed: number;
    }>;
    private history;
    private sessionPnl;
    getRealizedPnlToday(): Promise<number>;
    getRealizedPnl(): Promise<number>;
    getClosedTrades(): Promise<BrokerClosedTrade[]>;
    getRiskSnapshot(): Promise<{
        equity: number;
        dailyLossPct: number;
        exposureCount: number;
    }>;
    getSizingContext(symbol: string): Promise<SizingContext>;
}
