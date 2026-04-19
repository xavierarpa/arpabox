/** ArpaBox shared types — enums and data structures used across the codebase. */

export const Direction = {
  UP_BOX: 'UP_BOX',
  DOWN_BOX: 'DOWN_BOX',
} as const;

export type Direction = (typeof Direction)[keyof typeof Direction];

export const BoxPhase = {
  BUILDING: 'BUILDING',
  CONFIRMED: 'CONFIRMED',
  BROKEN: 'BROKEN',
} as const;

export type BoxPhase = (typeof BoxPhase)[keyof typeof BoxPhase];

export interface Candle {
  timestamp: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface Box {
  top: number;
  bottom: number;
  phase: BoxPhase;
  direction: Direction;
}

export function createBox(partial?: Partial<Box>): Box {
  return {
    top: 0,
    bottom: 0,
    phase: BoxPhase.BUILDING,
    direction: Direction.UP_BOX,
    ...partial,
  };
}
