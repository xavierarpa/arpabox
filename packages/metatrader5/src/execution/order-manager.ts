/**
 * Order manager — MT5 subclass of core OrderManagerBase.
 */

import {
  OrderManagerBase,
  type Logger,
  type Signal,
  type FragmentedOrder,
} from '@arpabox/core';
import type { MT5BridgeClient } from '../lib/mt5-bridge.js';

const MAGIC_NUMBER = 202604;

export class OrderManager extends OrderManagerBase {
  private client: MT5BridgeClient;

  constructor(client: MT5BridgeClient, logger: Logger) {
    super(logger);
    this.client = client;
  }

  protected async sendMarketOrder(
    signal: Signal,
    symbol: string,
    lot: number,
    _extras?: Record<string, unknown>,
  ): Promise<string | number | null> {
    const type = signal.direction === 'BULLISH' ? 'ORDER_TYPE_BUY' : 'ORDER_TYPE_SELL';
    const result = await this.client.orderSend({
      action: 'TRADE_ACTION_DEAL',
      symbol,
      volume: lot,
      type,
      sl: signal.slPrice,
      magic: MAGIC_NUMBER,
      deviation: 20,
      comment: `ArpaBox ${signal.type}`,
    });
    return result.order;
  }

  protected async sendLimitOrder(
    fo: FragmentedOrder,
    symbol: string,
    _extras?: Record<string, unknown>,
  ): Promise<string | number | null> {
    const result = await this.client.orderSend({
      action: 'TRADE_ACTION_PENDING',
      symbol,
      volume: fo.lot,
      type: fo.orderType === 'BUY_LIMIT' ? 'ORDER_TYPE_BUY_LIMIT' : 'ORDER_TYPE_SELL_LIMIT',
      price: fo.level,
      sl: fo.sl,
      magic: MAGIC_NUMBER,
      comment: `ArpaBox frag`,
    });
    return result.order;
  }

  protected async cancelOrder(
    orderId: string | number,
    _symbol: string,
    _extras?: Record<string, unknown>,
  ): Promise<void> {
    await this.client.cancelOrder(Number(orderId));
  }
}
