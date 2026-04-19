/** Structured JSONL logger with per-category file rotation. */
export declare class StructuredLogger {
    private baseDir;
    constructor(baseDir: string, environment?: string);
    log(category: string, entry: Record<string, unknown>): void;
    analysis(entry: Record<string, unknown>): void;
    signal(entry: Record<string, unknown>): void;
    order(entry: Record<string, unknown>): void;
    position(entry: Record<string, unknown>): void;
    state(entry: Record<string, unknown>): void;
    error(entry: Record<string, unknown>): void;
    summary(entry: Record<string, unknown>): void;
    info(message: string): void;
}
//# sourceMappingURL=logger.d.ts.map