/**
 * Operate engine — adapter contracts.
 *
 * The runner only depends on these interfaces. Each platform (MT5, eToro)
 * supplies a concrete `QuoteSource` and `OrderRouter`. The runner is
 * intentionally broker-agnostic so a third platform can be added later
 * by implementing the same two interfaces.
 */
import type { Candle } from './pine-types.js';
export type { Candle } from './pine-types.js';
export interface Tick {
    /** Broker chart price (bid for MT5). Execution uses the appropriate bid/ask side. */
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
 * Ticks detect bar boundaries; authoritative getCandles data drives strategy
 * evaluation. Sampled REST quotes must never be treated as complete OHLCV.
 */
export interface QuoteSource {
    /** Authoritative broker candles, oldest first, excluding the open bar. */
    getCandles(symbol: string, timeframe: Timeframe, count: number): Promise<Candle[]>;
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
    riskPct?: number;
    maxOpenPositions?: number;
    deviationPoints?: number;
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
    /** Confirmed volume executed; never inferred from a submitted request. */
    executedVolume?: number;
    /** Raw broker payload for the events log. */
    raw: Record<string, unknown>;
}
/** A confirmed broker rejection, distinct from a timeout with unknown outcome. */
export declare class BrokerOrderRejectedError extends Error {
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
    clientId?: string;
    positionId: string;
    openedAt: number;
}
export interface BrokerClosedTrade {
    brokerDealId: string;
    positionId: string;
    clientId: string;
    symbol: string;
    direction: 1 | -1;
    /** Closed volume in broker lots, not Pine units. */
    volume: number;
    entryPrice: number;
    exitPrice: number;
    openedAt: number;
    closedAt: number;
    pnl: number;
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
    environment?: 'demo' | 'real';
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
    /** Actual broker close deals, including partial closes, in stable fill order. */
    getClosedTrades(): Promise<BrokerClosedTrade[]>;
    /** Place a new entry (market or pending). */
    openOrder(request: OrderRequest): Promise<OrderResult>;
    /** Modify the stop-loss of an open position. */
    modifyStop(brokerOrderId: string, symbol: string, newStop: number, takeProfit?: number | null, riskPct?: number): Promise<void>;
    /** Close a single position. */
    closePosition(request: ClosePositionRequest): Promise<OrderResult>;
    /** Close every position owned by this session. Used by `flatten=true`. */
    flatten(): Promise<{
        closed: number;
        failed: number;
    }>;
    /**
     * Realized cash PnL including fees since UTC midnight, scoped to this session.
     * Unavailable history must reject, never masquerade as zero PnL.
     */
    getRealizedPnlToday(): Promise<number>;
    /** Cumulative session PnL, including opening fees and broker-triggered exits. */
    getRealizedPnl(): Promise<number>;
    /** Account-wide limits include unrelated positions and pending orders. */
    getRiskSnapshot(): Promise<{
        equity: number;
        dailyLossPct: number;
        exposureCount: number;
    }>;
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
 * that cannot resolve conversion must leave it null and refuse sizing.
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
     * conversion symbol (callers must refuse the order).
     */
    fxRateProfitToAccount: number | null;
    bid: number;
    ask: number;
    quoteTime: number;
    /** Conservative entry-price allowance in price units. */
    slippageDistance: number;
    /** Broker contract units represented by one lot. */
    unitsPerLot: number;
    /** Deposit-currency value of a one-price-unit move for one Pine unit. */
    pointValue: number;
    /** Quote point used by MT5's deviation field; distinct from tickSize. */
    pointSize: number;
}
export type Timeframe = 'M1' | 'M5' | 'M15' | 'M30' | 'H1' | 'H4' | 'D1';
export declare const TIMEFRAME_MS: Record<Timeframe, number>;
