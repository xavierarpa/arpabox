/** Trend enum for ArpaBox. */

export const Trend = {
  BULLISH: 'BULLISH',
  BEARISH: 'BEARISH',
  UNDEFINED: 'UNDEFINED',
} as const;

export type Trend = (typeof Trend)[keyof typeof Trend];
