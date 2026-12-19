/**
 * Order manager — eToro subclass of core OrderManagerBase.
 */

import {
  OrderManagerBase,
  type Logger,
} from '@arpabox/core';
import type { Signal } from '@arpabox/core';
import type { FragmentedOrder } from '@arpabox/core';
import { Trend } from '@arpabox/core';
import type { EtoroClient } from '../lib/client.js';

export class OrderManager extends OrderManagerBase {
  private client: EtoroClient;
  private env: string;

  constructor(client: EtoroClient, logger: Logger, env: string) {
    super(logger);
    this.client = client;
    this.env = env;
  }

  protected async sendMarketOrder(
    signal: Signal, symbol: string, lot: number, extras?: Record<string, unknown>,
  ): Promise<string | null> {
    const instrumentId = extras?.instrument_id as number;
    const isBuy = signal.direction === Trend.BULLISH;
    const resp = await this.client.openOrderByUnits(
      this.env, instrumentId, lot, isBuy, 1, signal.slPrice,
    );
    const id = resp.orderId ?? resp.positionId;
    return id != null ? String(id) : null;
  }

  protected async sendLimitOrder(
    fo: FragmentedOrder, symbol: string, extras?: Record<string, unknown>,
  ): Promise<string | null> {
    const instrumentId = extras?.instrument_id as number;
    const isBuy = fo.orderType === 'BUY_LIMIT';
    const resp = await this.client.placeLimitOrder(
      this.env, instrumentId, fo.level, isBuy, fo.lot, 1, fo.sl,
    );
    const id = resp.orderId;
    return id != null ? String(id) : null;
  }

  protected async cancelOrder(
    orderId: string | number, _symbol: string, _extras?: Record<string, unknown>,
  ): Promise<void> {
    await this.client.cancelOpenOrder(this.env, Number(orderId));
  }
}
