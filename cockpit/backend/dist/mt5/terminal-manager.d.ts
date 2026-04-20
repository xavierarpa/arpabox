import type { Mt5Account, Mt5ManualAccount, TerminalInstance } from './types.js';
export declare class TerminalManager {
    private instances;
    private processes;
    private healthTimer;
    private portablesRoot;
    constructor(portablesRoot: string);
    /**
     * Register an externally-running EA instance (manual mode).
     * No portable dir, no process — just records the port/auth so bridgeCall works.
     */
    registerManual(account: Mt5ManualAccount, port: number, authToken: string): TerminalInstance;
    provision(account: Mt5Account): Promise<TerminalInstance>;
    launch(accountId: string): Promise<void>;
    stop(accountId: string): Promise<void>;
    getInstance(accountId: string): TerminalInstance | undefined;
    getUrl(accountId: string): string;
    getAllInstances(): TerminalInstance[];
    startHealthMonitor(): void;
    stopHealthMonitor(): void;
    shutdown(): Promise<void>;
    private requireInstance;
    private setupPortableDir;
    private deployEA;
    private compileEA;
    /** Find the MQL5/Include folder in the MT5 data directory (%APPDATA%/MetaQuotes/Terminal/<hash>/). */
    private findMt5DataInclude;
    private waitForHealth;
    private checkAllHealth;
}
