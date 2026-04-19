/**
 * Abstract base classes for order & position management.
 *
 * Platforms subclass these and override the API-specific methods.
 * All logging and common logic live here so it's written once.
 */
import type { Signal } from '../strategy/signals.js';
import type { Box } from '../strategy/types.js';
import type { FragmentedOrder } from '../strategy/risk.js';
import type { OrderLog, PositionLog } from '../logging/schemas.js';
import { Trend } from '../strategy/trend.js';
export interface PendingOrder {
    orderId: string | number;
    symbol: string;
    direction: Trend;
    entryPrice: number;
    slPrice: number;
    lot: number;
    placedAt: string;
    extras: Record<string, unknown>;
}
export interface OpenPosition {
    positionId: string | number;
    symbol: string;
    direction: Trend;
    entryPrice: number;
    currentSl: number;
    lot: number;
    atBreakeven: boolean;
    extras: Record<string, unknown>;
}
export interface Logger {
    order(log: OrderLog): void;
    position(log: PositionLog): void;
}
export declare abstract class OrderManagerBase {
    protected logger: Logger;
    pending: Map<string | number, PendingOrder>;
    constructor(logger: Logger);
    protected abstract sendMarketOrder(signal: Signal, symbol: string, lot: number, extras?: Record<string, unknown>): Promise<string | number | null>;
    protected abstract sendLimitOrder(fo: FragmentedOrder, symbol: string, extras?: Record<string, unknown>): Promise<string | number | null>;
    protected abstract cancelOrder(orderId: string | number, symbol: string, extras?: Record<string, unknown>): Promise<void>;
    placeMarketOrder(signal: Signal, symbol: string, lot: number, extras?: Record<string, unknown>): Promise<string | number | null>;
    placeLimitOrders(orders: FragmentedOrder[], symbol: string, extras?: Record<string, unknown>): Promise<(string | number)[]>;
    cancelAllPending(symbol: string): Promise<void>;
}
export declare abstract class PositionManagerBase {
    protected logger: Logger;
    positions: Map<string | number, OpenPosition>;
    constructor(logger: Logger);
    track(pos: OpenPosition): void;
    protected abstract modifySl(pos: OpenPosition, newSl: number): Promise<void>;
    protected abstract closePos(pos: OpenPosition): Promise<void>;
    protected abstract getExitPrice(pos: OpenPosition): Promise<number>;
    moveToBreakeven(pos: OpenPosition, currentPrice: number): Promise<void>;
    trailSlWithBox(pos: OpenPosition, box: Box): Promise<void>;
    closePosition(pos: OpenPosition, reason: string): Promise<void>;
    closeAll(reason?: string): Promise<void>;
}
//# sourceMappingURL=base.d.ts.map