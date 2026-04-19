/**
 * Order manager — eToro subclass of core OrderManagerBase.
 */
import { OrderManagerBase, type Logger } from '@arpabox/core';
import type { Signal } from '@arpabox/core';
import type { FragmentedOrder } from '@arpabox/core';
import type { EtoroClient } from '../lib/client.js';
export declare class OrderManager extends OrderManagerBase {
    private client;
    private env;
    constructor(client: EtoroClient, logger: Logger, env: string);
    protected sendMarketOrder(signal: Signal, symbol: string, lot: number, extras?: Record<string, unknown>): Promise<string | null>;
    protected sendLimitOrder(fo: FragmentedOrder, symbol: string, extras?: Record<string, unknown>): Promise<string | null>;
    protected cancelOrder(orderId: string | number, _symbol: string, _extras?: Record<string, unknown>): Promise<void>;
}
