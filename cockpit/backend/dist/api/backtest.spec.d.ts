/**
 * Tests for the /backtest/config endpoint.
 *
 * Goals (per TESTER_TODO P3):
 *  - The eToro and MT5 sources stay `enabled: false` until the TS adapters
 *    land. We never want a UI regression that lets users pick a source the
 *    runtime can't satisfy.
 *  - The default source falls back to `yahoo` whenever `arpabox.toml`
 *    requests a source that isn't enabled (otherwise the form would open on
 *    a disabled chip and the Run button would be permanently off).
 */
export {};
