/**
 * MT5 adapter for the Operate engine.
 *
 * - `Mt5QuoteSource` polls `/api/tick?symbol=...` at 1 Hz on the EA bridge.
 *   We deliberately use polling instead of the EA's WebSocket /ws because
 *   the cockpit only connects to the bridge over loopback HTTP today and a
 *   1 s cadence is enough for any timeframe ≥ M1, which is what Operate
 *   strategies use.
 * - `Mt5OrderRouter` sends real orders through `/api/open-position` and
 *   `/api/close-position`. It tags every order with the session's MAGIC
 *   number so flatten / metrics can scope to this session only.
 */
import type { BrokerCapabilities, BrokerPosition, ClosePositionRequest, OrderRequest, OrderResult, OrderRouter, QuoteSource, SizingContext, TickListener } from '../types.js';
export declare class Mt5QuoteSource implements QuoteSource {
    private readonly accountId;
    private readonly listeners;
    private symbols;
    private timer;
    private lastTickAt;
    constructor(accountId: string);
    start(symbols: string[]): Promise<void>;
    stop(): Promise<void>;
    onTick(listener: TickListener): () => void;
    isHealthy(): boolean;
    /** Wall-clock ms of the most recent tick this source observed. 0 if none. */
    getLastTickAt(): number;
    private pollOnce;
}
export declare class Mt5OrderRouter implements OrderRouter {
    private readonly accountId;
    private readonly magic;
    private readonly slippagePoints;
    constructor(accountId: string, magic: number, slippagePoints?: number);
    getCapabilities(): Promise<BrokerCapabilities>;
    getPositions(): Promise<BrokerPosition[]>;
    openOrder(request: OrderRequest): Promise<OrderResult>;
    modifyStop(brokerOrderId: string, _symbol: string, newStop: number): Promise<void>;
    closePosition(request: ClosePositionRequest): Promise<OrderResult>;
    flatten(): Promise<{
        closed: number;
        failed: number;
    }>;
    getRealizedPnlToday(): Promise<number>;
    getSizingContext(symbol: string): Promise<SizingContext | null>;
    /**
     * Resolve the spot rate that converts `from` currency into `to`. Tries
     * the direct pair `${from}${to}` first, then the inverted pair
     * `${to}${from}` (returning 1 / bid). Returns `null` when neither pair
     * is exposed by the broker — callers must then fall back to the
     * broker minimum lot rather than guessing.
     */
    private resolveFxRate;
}
