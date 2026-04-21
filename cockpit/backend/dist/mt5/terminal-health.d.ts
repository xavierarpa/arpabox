import type { HealthResponse, TerminalInstance } from './types.js';
export declare function checkHealth(instance: TerminalInstance): Promise<HealthResponse | null>;
export declare function bridgeCall<T>(instance: TerminalInstance, path: string): Promise<T>;
export declare function bridgePost<T>(instance: TerminalInstance, path: string, body: unknown): Promise<T>;
