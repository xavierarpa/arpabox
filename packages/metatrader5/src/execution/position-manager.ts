/**
 * Position manager — MT5 subclass of core PositionManagerBase.
 */

import {
  PositionManagerBase,
  type Logger,
  type OpenPosition,
} from '@arpabox/core';
import type { MT5BridgeClient } from '../lib/mt5-bridge.js';

export class PositionManager extends PositionManagerBase {
  private client: MT5BridgeClient;

  constructor(client: MT5BridgeClient, logger: Logger) {
    super(logger);
    this.client = client;
  }

  protected async modifySl(pos: OpenPosition, newSl: number): Promise<void> {
    await this.client.modifySl(
      Number(pos.positionId),
      pos.symbol,
      newSl,
    );
  }

  protected async closePos(pos: OpenPosition): Promise<void> {
    const mt5Type = pos.direction === 'BULLISH' ? 0 : 1;
    await this.client.closePosition(
      Number(pos.positionId),
      pos.symbol,
      mt5Type,
      pos.lot,
    );
  }

  protected async getExitPrice(pos: OpenPosition): Promise<number> {
    const tick = await this.client.getTick(pos.symbol);
    return pos.direction === 'BULLISH' ? tick.bid : tick.ask;
  }
}
