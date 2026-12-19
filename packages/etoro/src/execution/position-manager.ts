/**
 * Position manager — eToro subclass of core PositionManagerBase.
 */

import {
  PositionManagerBase,
  type Logger,
  type OpenPosition,
} from '@arpabox/core';
import type { EtoroClient } from '../lib/client.js';

export class PositionManager extends PositionManagerBase {
  private client: EtoroClient;
  private env: string;

  constructor(client: EtoroClient, logger: Logger, env: string) {
    super(logger);
    this.client = client;
    this.env = env;
  }

  protected async modifySl(_pos: OpenPosition, _newSl: number): Promise<void> {
    // eToro API updates SL atomically — not exposed separately in current API
  }

  protected async closePos(pos: OpenPosition): Promise<void> {
    await this.client.closePosition(this.env, Number(pos.positionId));
  }

  protected async getExitPrice(pos: OpenPosition): Promise<number> {
    return pos.currentSl;
  }
}
