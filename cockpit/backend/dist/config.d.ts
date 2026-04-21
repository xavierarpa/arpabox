/** Cockpit backend configuration — reads the merged workspace config. */
export interface Settings {
    workspaceRoot: string;
    corsOrigins: string[];
    host: string;
    port: number;
    arpaboxConfig: Record<string, unknown>;
}
export declare function getSettings(): Settings;
/** Clear cached settings (for tests or hot reload). */
export declare function resetSettings(): void;
