/**
 * Async HTTP client for the eToro Public REST API.
 *
 * Uses native fetch (Node 18+). Includes auth headers, rate limiting, and retry with backoff.
 */
export declare class EtoroClient {
    private apiKey;
    private userKey;
    private readLimiter;
    private writeLimiter;
    constructor(apiKey: string, userKey: string);
    private headers;
    private request;
    searchInstrument(symbol: string): Promise<Record<string, unknown>>;
    getInstruments(instrumentIds: number[]): Promise<Record<string, unknown>>;
    getRates(instrumentIds: number[]): Promise<Record<string, unknown>>;
    getCandles(instrumentId: number, direction?: 'asc' | 'desc', interval?: string, count?: number): Promise<Record<string, unknown>>;
    getInstrumentTypes(): Promise<Record<string, unknown>>;
    getExchanges(): Promise<Record<string, unknown>>;
    private tradePrefix;
    private infoPrefix;
    openOrderByAmount(env: string, instrumentId: number, amount: number, isBuy: boolean, leverage?: number, stopLossRate?: number, takeProfitRate?: number): Promise<Record<string, unknown>>;
    openOrderByUnits(env: string, instrumentId: number, units: number, isBuy: boolean, leverage?: number, stopLossRate?: number, takeProfitRate?: number): Promise<Record<string, unknown>>;
    placeLimitOrder(env: string, instrumentId: number, rate: number, isBuy: boolean, amount: number, leverage?: number, stopLossRate?: number, takeProfitRate?: number): Promise<Record<string, unknown>>;
    closePosition(env: string, positionId: number, unitsToDeduct?: number): Promise<Record<string, unknown>>;
    cancelLimitOrder(env: string, orderId: number): Promise<unknown>;
    cancelOpenOrder(env: string, orderId: number): Promise<unknown>;
    cancelCloseOrder(env: string, orderId: number): Promise<unknown>;
    getPnl(env: string): Promise<Record<string, unknown>>;
    getPortfolio(env: string): Promise<Record<string, unknown>>;
    getOrderInfo(env: string, orderId: number): Promise<Record<string, unknown>>;
    getTradeHistory(): Promise<Record<string, unknown>>;
    getAgentPortfolios(): Promise<Record<string, unknown>>;
    createAgentPortfolio(name: string, investmentAmount: number): Promise<Record<string, unknown>>;
    deleteAgentPortfolio(portfolioId: string): Promise<unknown>;
    getWatchlists(): Promise<Record<string, unknown>>;
    createWatchlist(name: string): Promise<Record<string, unknown>>;
    deleteWatchlist(watchlistId: string): Promise<unknown>;
    addWatchlistItems(watchlistId: string, instrumentIds: number[]): Promise<Record<string, unknown>>;
    removeWatchlistItems(watchlistId: string, instrumentIds: number[]): Promise<unknown>;
    getMarketRecommendations(count?: number): Promise<Record<string, unknown>>;
    searchUsers(params: Record<string, string>): Promise<Record<string, unknown>>;
    getUserGain(username: string): Promise<Record<string, unknown>>;
    getUserPortfolio(username: string): Promise<Record<string, unknown>>;
    getMe(): Promise<Record<string, unknown>>;
    close(): Promise<void>;
}
