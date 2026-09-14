/**
 * eToro adapter for the Operate engine.
 *
 * Scope note: eToro live trading is intentionally **off** by default. The
 * REST surface for order placement on eToro is available in `accounts.ts`,
 * but the broker has tight rate limits, no real tick stream, and idempotency
 * caveats that make autonomous trading risky without a dedicated test
 * harness. Operate ships with a clear error so users do not accidentally
 * point a real-money eToro account at a live runner before that work lands.
 *
 * MT5 is the supported live platform today.
 */
import type { BrokerCapabilities, BrokerPosition, ClosePositionRequest, OrderRequest, OrderResult, OrderRouter, QuoteSource, TickListener } from '../types.js';
export declare class EtoroQuoteSource implements QuoteSource {
    getCandles(): Promise<never>;
    start(): Promise<void>;
    stop(): Promise<void>;
    onTick(_listener: TickListener): () => void;
    isHealthy(): boolean;
    getLastTickAt(): number;
}
export declare class EtoroOrderRouter implements OrderRouter {
    getCapabilities(): Promise<BrokerCapabilities>;
    getPositions(): Promise<BrokerPosition[]>;
    getClosedTrades(): Promise<never>;
    openOrder(_request: OrderRequest): Promise<OrderResult>;
    modifyStop(): Promise<void>;
    closePosition(_request: ClosePositionRequest): Promise<OrderResult>;
    flatten(): Promise<{
        closed: number;
        failed: number;
    }>;
    getRealizedPnlToday(): Promise<number>;
    getRealizedPnl(): Promise<number>;
    getRiskSnapshot(): Promise<never>;
    getSizingContext(): Promise<null>;
}
