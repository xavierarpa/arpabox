/**
 * LiveSessionRunner — drives one OperateSession end-to-end.
 *
 * Responsibilities:
 *   1. Start the QuoteSource and pipe ticks to per-symbol candle aggregators.
 *   2. On every closed candle, feed it to the strategy runtime, then
 *      intercept any `strategy.entry` / `strategy.exit` / `strategy.close`
 *      calls and route them to the OrderRouter.
 *   3. Maintain capability heartbeat: pause the session if the broker loses
 *      trade-allowed; auto-resume requires manual UI action.
 *   4. Update `session.metrics` from broker positions every heartbeat.
 *   5. Honour `flatten` on stop.
 *
 * The runner does not own session persistence — it mutates the
 * `OperateSessionSummary` reference handed in by the manager, and a
 * `persist` callback is invoked after every status / metric change so the
 * route handlers see a fresh view on the next GET.
 */
import type { OrderRouter, QuoteSource, Timeframe } from './types.js';
import type { OperateSessionSummary } from '../api/operate.js';
export interface RunnerDeps {
    session: OperateSessionSummary;
    platform: 'mt5' | 'etoro';
    environment: string;
    timeframe: Timeframe;
    quotes: QuoteSource;
    router: OrderRouter;
    /** Persist the session to disk after a mutation. */
    persist: () => void;
}
export declare class LiveSessionRunner {
    private readonly deps;
    private readonly aggregator;
    private readonly events;
    private readonly perSymbol;
    private strategy;
    private heartbeatTimer;
    private offTick;
    private offCandle;
    private stopping;
    private firstTickReceived;
    constructor(deps: RunnerDeps);
    /** Resolve and validate the strategy + broker capabilities. Throws on failure. */
    preflight(): Promise<void>;
    start(): Promise<void>;
    stop(opts: {
        flatten: boolean;
    }): Promise<void>;
    pause(): void;
    resume(): void;
    /**
     * Wrap `rt.strategy.entry` / `exit` / `close` so calls flow to both the
     * in-memory simulator (for shadow PnL / equity) and the real broker via
     * the OrderRouter. The runtime tracks `live=true` so equity stays
     * meaningful for diagnostics.
     */
    private wrapStrategy;
    private onClosedCandle;
    private heartbeat;
    private refreshSizingContexts;
    static get magic(): number;
}
