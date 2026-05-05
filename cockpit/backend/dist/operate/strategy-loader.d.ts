/**
 * Strategy loader and SL pre-flight.
 *
 * - `loadStrategyModule` resolves `scripts/pines/js/<file>.js` and dynamically
 *   imports it. The module exports `pineMain(rt)` and `PINE_SETTINGS`.
 * - `preflightStopLoss` reads the original `.pine` source and asserts that
 *   every `strategy.entry` call carries a stop-loss (either as the 5th
 *   positional argument, the `stop=` named argument, or via a paired
 *   `strategy.exit(..., stop=...)` call). This is the single most important
 *   real-money guardrail — a strategy that opens positions without an SL
 *   would otherwise leak unbounded risk.
 */
import type { PineMainFn, PineSettings } from './pine-types.js';
export type { PineMainFn } from './pine-types.js';
export interface LoadedStrategy {
    pineMain: PineMainFn;
    settings: PineSettings;
    declKind: 'strategy' | 'indicator' | 'library';
    jsPath: string;
    pinePath: string;
}
/**
 * Resolve `<jsName>` to `scripts/pines/js/<jsName>` (auto-appends `.js`)
 * and dynamic-import it. Throws if the file does not exist or is not a
 * strategy.
 *
 * `strategyFile` is whatever the user picked in the wizard; we accept both
 * `ArpaBox_Strategy.js` and `ArpaBox_Strategy.pine` so the UI can stay
 * consistent across pages (some pages call it the JS, some the source).
 */
export declare function loadStrategyModule(strategyFile: string): Promise<LoadedStrategy>;
/**
 * Inspect the Pine source for any `strategy.entry(...)` call that lacks a
 * stop-loss. We accept either:
 *   - 5th positional argument
 *   - `stop=...` named argument
 *   - a paired `strategy.exit(..., stop=...)` for the same id elsewhere in the file
 *
 * The check is intentionally conservative: if we cannot read the file or
 * cannot prove SL is set, we **fail closed** (refuse the start). Real money
 * never starts trading on a strategy whose SL we cannot verify.
 */
export declare function preflightStopLoss(pinePath: string): {
    ok: true;
} | {
    ok: false;
    reason: string;
};
