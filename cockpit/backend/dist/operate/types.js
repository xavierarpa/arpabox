/**
 * Operate engine — adapter contracts.
 *
 * The runner only depends on these interfaces. Each platform (MT5, eToro)
 * supplies a concrete `QuoteSource` and `OrderRouter`. The runner is
 * intentionally broker-agnostic so a third platform can be added later
 * by implementing the same two interfaces.
 */
/** A confirmed broker rejection, distinct from a timeout with unknown outcome. */
export class BrokerOrderRejectedError extends Error {
}
export const TIMEFRAME_MS = {
    M1: 60_000,
    M5: 5 * 60_000,
    M15: 15 * 60_000,
    M30: 30 * 60_000,
    H1: 60 * 60_000,
    H4: 4 * 60 * 60_000,
    D1: 24 * 60 * 60_000,
};
