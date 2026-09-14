/**
 * eToro adapter for the Operate engine.
 *
 * Scope note: eToro live trading is intentionally **off** by default. The
 * REST surface for order placement on eToro is available in `accounts.ts`,
 * but the broker has tight rate limits, no real tick stream, and idempotency
 * caveats that make autonomous trading risky without a dedicated test
 * harness. Operate ships with a clear error so users do not accidentally
 * point a real-money eToro account at a live runner before that work lands.
 *
 * MT5 is the supported live platform today.
 */

import type {
  BrokerCapabilities,
  BrokerPosition,
  ClosePositionRequest,
  OrderRequest,
  OrderResult,
  OrderRouter,
  QuoteSource,
  TickListener,
} from '../types.js';

const ETORO_NOT_SUPPORTED =
  'Operate does not yet support live eToro trading. Use an MT5 account for autonomous sessions, ' +
  'or open a manual trade from the Accounts page.';

export class EtoroQuoteSource implements QuoteSource {
  async getCandles(): Promise<never> {
    throw new Error(ETORO_NOT_SUPPORTED);
  }
  async start(): Promise<void> {
    throw new Error(ETORO_NOT_SUPPORTED);
  }
  async stop(): Promise<void> {
    /* no-op */
  }
  onTick(_listener: TickListener): () => void {
    return () => {
      /* no-op */
    };
  }
  isHealthy(): boolean {
    return false;
  }
  getLastTickAt(): number {
    return 0;
  }
}

export class EtoroOrderRouter implements OrderRouter {
  async getCapabilities(): Promise<BrokerCapabilities> {
    return {
      tradeAllowed: false,
      bridgeReady: false,
      reason: ETORO_NOT_SUPPORTED,
    };
  }
  async getPositions(): Promise<BrokerPosition[]> {
    throw new Error(ETORO_NOT_SUPPORTED);
  }
  async getClosedTrades(): Promise<never> {
    throw new Error(ETORO_NOT_SUPPORTED);
  }
  async openOrder(_request: OrderRequest): Promise<OrderResult> {
    throw new Error(ETORO_NOT_SUPPORTED);
  }
  async modifyStop(): Promise<void> {
    throw new Error(ETORO_NOT_SUPPORTED);
  }
  async closePosition(_request: ClosePositionRequest): Promise<OrderResult> {
    throw new Error(ETORO_NOT_SUPPORTED);
  }
  async flatten(): Promise<{ closed: number; failed: number }> {
    throw new Error(ETORO_NOT_SUPPORTED);
  }
  async getRealizedPnlToday(): Promise<number> {
    throw new Error(ETORO_NOT_SUPPORTED);
  }
  async getRealizedPnl(): Promise<number> {
    throw new Error(ETORO_NOT_SUPPORTED);
  }
  async getRiskSnapshot(): Promise<never> {
    throw new Error(ETORO_NOT_SUPPORTED);
  }
  async getSizingContext(): Promise<null> {
    return null;
  }
}
