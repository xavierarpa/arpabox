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
const ETORO_NOT_SUPPORTED = 'Operate does not yet support live eToro trading. Use an MT5 account for autonomous sessions, ' +
    'or open a manual trade from the Accounts page.';
export class EtoroQuoteSource {
    async start() {
        throw new Error(ETORO_NOT_SUPPORTED);
    }
    async stop() {
        /* no-op */
    }
    onTick(_listener) {
        return () => {
            /* no-op */
        };
    }
    isHealthy() {
        return false;
    }
    getLastTickAt() {
        return 0;
    }
}
export class EtoroOrderRouter {
    async getCapabilities() {
        return {
            tradeAllowed: false,
            bridgeReady: false,
            reason: ETORO_NOT_SUPPORTED,
        };
    }
    async getPositions() {
        return [];
    }
    async openOrder(_request) {
        throw new Error(ETORO_NOT_SUPPORTED);
    }
    async modifyStop() {
        throw new Error(ETORO_NOT_SUPPORTED);
    }
    async closePosition(_request) {
        throw new Error(ETORO_NOT_SUPPORTED);
    }
    async flatten() {
        return { closed: 0, failed: 0 };
    }
    async getRealizedPnlToday() {
        return 0;
    }
    async getSizingContext() {
        return null;
    }
}
