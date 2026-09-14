import type { OrderRouter, QuoteSource, SizingContext, Timeframe } from './types.js';
import type { PineRuntimeLike, PineRuntimeOptions, PineSettings, PineStrategyOptions } from './pine-types.js';
import type { OperateSessionSummary } from '../api/operate.js';
type RuntimeCtor = new (settings?: PineSettings, opts?: PineRuntimeOptions) => PineRuntimeLike;
export interface RunnerDeps {
    session: OperateSessionSummary;
    platform: 'mt5' | 'etoro';
    environment: string;
    timeframe: Timeframe;
    quotes: QuoteSource;
    router: OrderRouter;
    persist: () => void;
    /** In-process test seam; production resolves the workspace runtime. */
    runtimeCtor?: RuntimeCtor;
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
    private queue;
    private stopPromise;
    private flattened;
    private stopping;
    private ready;
    constructor(deps: RunnerDeps);
    preflight(): Promise<void>;
    start(): Promise<void>;
    stop(opts: {
        flatten: boolean;
    }): Promise<void>;
    pause(): void;
    resume(): Promise<void>;
    private lifecycle;
    private isStopping;
    private fail;
    private enqueue;
    private assertCapabilities;
    private clearIntents;
    private wrapStrategy;
    private fillBarIndex;
    private evaluate;
    private processClosedBars;
    private executeIntents;
    private closeOwnedPosition;
    private refreshMetrics;
    private heartbeat;
    static get magic(): number;
}
export declare function validateRisk(risk: OperateSessionSummary['risk']): void;
export declare function isTradingWindow(time: number): boolean;
export declare function computeVolume(args: {
    userQty: number | null;
    riskPct: number;
    entryPrice: number;
    stopPrice: number;
    sizing: SizingContext | null;
    quantityPrice?: number;
    quantityEquity?: number;
    strategyOptions?: PineStrategyOptions;
}): number;
export declare function closeVolume(requested: number, remaining: number, sizing: SizingContext): number;
export {};
