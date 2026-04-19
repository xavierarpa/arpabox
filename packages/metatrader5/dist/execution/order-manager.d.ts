/**
 * Order manager — MT5 subclass of core OrderManagerBase.
 */
import { OrderManagerBase, type Logger, type Signal, type FragmentedOrder } from '@arpabox/core';
import type { MT5BridgeClient } from '../lib/mt5-bridge.js';
export declare class OrderManager extends OrderManagerBase {
    private client;
    constructor(client: MT5BridgeClient, logger: Logger);
    protected sendMarketOrder(signal: Signal, symbol: string, lot: number, _extras?: Record<string, unknown>): Promise<string | number | null>;
    protected sendLimitOrder(fo: FragmentedOrder, symbol: string, _extras?: Record<string, unknown>): Promise<string | number | null>;
    protected cancelOrder(orderId: string | number, _symbol: string, _extras?: Record<string, unknown>): Promise<void>;
}
//# sourceMappingURL=order-manager.d.ts.map