/** ArpaBox shared types — enums and data structures used across the codebase. */
export declare const Direction: {
    readonly UP_BOX: "UP_BOX";
    readonly DOWN_BOX: "DOWN_BOX";
};
export type Direction = (typeof Direction)[keyof typeof Direction];
export declare const BoxPhase: {
    readonly BUILDING: "BUILDING";
    readonly CONFIRMED: "CONFIRMED";
    readonly BROKEN: "BROKEN";
};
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
export declare function createBox(partial?: Partial<Box>): Box;
//# sourceMappingURL=types.d.ts.map