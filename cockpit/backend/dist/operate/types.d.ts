/**
 * Operate engine — adapter contracts.
 *
 * The runner only depends on these interfaces. Each platform (MT5, eToro)
 * supplies a concrete `QuoteSource` and `OrderRouter`. The runner is
 * intentionally broker-agnostic so a third platform can be added later
 * by implementing the same two interfaces.
 */
export type { Candle } from './pine-types.js';
export interface Tick {
    /** Mid price (bid+ask)/2 if both available, otherwise last/bid. */
    price: number;
    bid?: number;
    ask?: number;
    /** Tick timestamp in ms since epoch. */
    time: number;
    /** Optional volume (per-tick). */
    volume?: number;
}
export type TickListener = (symbol: string, tick: Tick) => void;
/**
 * QuoteSource — produces a stream of ticks for the requested symbols.
 *
 * Implementations may either push real broker ticks (MT5 WebSocket) or
 * synthesise them from periodic REST snapshots (eToro). The runner does not
 * care; it only consumes `onTick` and aggregates into closed candles.
 */
export interface QuoteSource {
    /** Begin streaming ticks for these symbols. Idempotent. */
    start(symbols: string[]): Promise<void>;
    /** Stop streaming and release resources. */
    stop(): Promise<void>;
    /** Subscribe to ticks. Returns an unsubscribe function. */
    onTick(listener: TickListener): () => void;
    /** True if the stream has produced at least one tick recently (≤30 s). */
    isHealthy(): boolean;
    /** Wall-clock ms since epoch of the most recent tick observed (0 if none). */
    getLastTickAt(): number;
}
export interface OrderRequest {
    /** Stable id chosen by the strategy (Pine `strategy.entry` id). */
    clientId: string;
    symbol: string;
    /** 1 = long / buy, -1 = short / sell. */
    direction: 1 | -1;
    /** Volume in broker units (lots for MT5, units for eToro). */
    volume: number;
    /** Pending entry limit price; `null` for market. */
    limitPrice: number | null;
    /** Stop-loss price (already mandatory by SL pre-flight). */
    stopLoss: number;
    /** Optional take-profit price. */
    takeProfit?: number | null;
    /** Free-form comment (max 31 chars on MT5). */
    comment?: string;
}
export interface OrderResult {
    /** Broker's order/position id. */
    brokerOrderId: string;
    /** Fill price if available immediately (market orders), else null. */
    fillPrice: number | null;
    /** Raw broker payload for the events log. */
    raw: Record<string, unknown>;
}
export interface BrokerPosition {
    brokerOrderId: string;
    symbol: string;
    direction: 1 | -1;
    volume: number;
    openPrice: number;
    currentPrice: number;
    stopLoss: number;
    takeProfit: number | null;
    unrealizedPnl: number;
    /** Free-form comment / magic. */
    comment?: string;
}
export interface ClosePositionRequest {
    brokerOrderId: string;
    symbol: string;
    direction: 1 | -1;
    volume: number;
}
export interface BrokerCapabilities {
    /** True if the broker is currently accepting writes. */
    tradeAllowed: boolean;
    /** True if the underlying connection (bridge / API) is responsive. */
    bridgeReady: boolean;
    /** Optional human-readable reason if anything is degraded. */
    reason?: string;
}
/**
 * OrderRouter — routes orders to a broker. Pure write surface; reads happen
 * through `getPositions` / `getCapabilities` so the runner can keep its
 * metrics and capability heartbeat warm without coupling to broker SDKs.
 */
export interface OrderRouter {
    /** Refresh capability state from the broker. Called every heartbeat. */
    getCapabilities(): Promise<BrokerCapabilities>;
    /** Resolve current positions opened by this session. */
    getPositions(): Promise<BrokerPosition[]>;
    /** Place a new entry (market or pending). */
    openOrder(request: OrderRequest): Promise<OrderResult>;
    /** Modify the stop-loss of an open position. */
    modifyStop(brokerOrderId: string, symbol: string, newStop: number): Promise<void>;
    /** Close a single position. */
    closePosition(request: ClosePositionRequest): Promise<OrderResult>;
    /** Close every position owned by this session. Used by `flatten=true`. */
    flatten(): Promise<{
        closed: number;
        failed: number;
    }>;
    /**
     * Sum of realized PnL (profit + swap + commission) from closed deals
     * since the start of the trading day, scoped to this session’s magic.
     * Implementations that cannot compute it should return 0.
     */
    getRealizedPnlToday(): Promise<number>;
    /**
     * Resolve sizing inputs for risk-based volume calculation. Returns
     * `null` if the broker cannot provide them (eToro stub).
     */
    getSizingContext(symbol: string): Promise<SizingContext | null>;
}
/**
 * Inputs needed to size an order from a percent-of-equity risk budget.
 * `tickValue` is the cash P&L per `tickSize` price move for one whole
 * lot, expressed in `profitCurrency`. When `profitCurrency` differs
 * from `accountCurrency`, `fxRateProfitToAccount` carries the broker
 * spot rate (1 unit of profit currency → account currency). Adapters
 * that cannot resolve the conversion symbol leave it as `null`, in
 * which case the runner falls back to the broker minimum lot rather
 * than over-sizing.
 */
export interface SizingContext {
    /** Equity in `accountCurrency`. */
    equity: number;
    accountCurrency: string;
    symbol: string;
    /** Smallest price increment (e.g. 0.01 on XAUUSD). */
    tickSize: number;
    /** Cash P&L per one lot per one `tickSize` move (profitCurrency). */
    tickValue: number;
    /** Broker minimum lot. */
    volumeMin: number;
    /** Broker maximum lot. */
    volumeMax: number;
    /** Broker lot increment. */
    volumeStep: number;
    profitCurrency: string;
    /**
     * Multiplier converting `profitCurrency` into `accountCurrency`. 1 when
     * currencies match. `null` when the adapter could not resolve a
     * conversion symbol (defensive: callers must fall back to volumeMin).
     */
    fxRateProfitToAccount: number | null;
}
export type Timeframe = 'M1' | 'M5' | 'M15' | 'M30' | 'H1' | 'H4' | 'D1';
export declare const TIMEFRAME_MS: Record<Timeframe, number>;
