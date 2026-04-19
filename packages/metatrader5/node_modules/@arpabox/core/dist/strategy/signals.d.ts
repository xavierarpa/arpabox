/** Signal types for ArpaBox trading. */
import type { Box } from './types.js';
import type { Trend } from './trend.js';
export declare const SignalType: {
    readonly SIGNAL_A: "SIGNAL_A";
    readonly SIGNAL_B: "SIGNAL_B";
};
export type SignalType = (typeof SignalType)[keyof typeof SignalType];
export interface Signal {
    type: SignalType;
    direction: Trend;
    entryPrice: number;
    slPrice: number;
    box?: Box;
    timestamp: string;
}
//# sourceMappingURL=signals.d.ts.map