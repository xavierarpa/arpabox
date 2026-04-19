/** ArpaBox shared types — enums and data structures used across the codebase. */
export const Direction = {
    UP_BOX: 'UP_BOX',
    DOWN_BOX: 'DOWN_BOX',
};
export const BoxPhase = {
    BUILDING: 'BUILDING',
    CONFIRMED: 'CONFIRMED',
    BROKEN: 'BROKEN',
};
export function createBox(partial) {
    return {
        top: 0,
        bottom: 0,
        phase: BoxPhase.BUILDING,
        direction: Direction.UP_BOX,
        ...partial,
    };
}
//# sourceMappingURL=types.js.map