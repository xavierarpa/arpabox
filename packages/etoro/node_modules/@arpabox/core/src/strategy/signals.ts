/** Signal types for ArpaBox trading. */

import type { Box } from './types.js';
import type { Trend } from './trend.js';

export const SignalType = {
  SIGNAL_A: 'SIGNAL_A',
  SIGNAL_B: 'SIGNAL_B',
} as const;

export type SignalType = (typeof SignalType)[keyof typeof SignalType];

export interface Signal {
  type: SignalType;
  direction: Trend;
  entryPrice: number;
  slPrice: number;
  box?: Box;
  timestamp: string;
}
