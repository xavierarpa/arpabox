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
<<<<<<< Updated upstream
=======
    remove(accountId: string, options?: {
        deletePortable?: boolean;
    }): Promise<void>;
>>>>>>> Stashed changes
    getInstance(accountId: string): TerminalInstance | undefined;
    getUrl(accountId: string): string;
    getAllInstances(): TerminalInstance[];
    startHealthMonitor(): void;
    stopHealthMonitor(): void;
    shutdown(): Promise<void>;
    private requireInstance;
<<<<<<< Updated upstream
=======
    private allocatePort;
>>>>>>> Stashed changes
    private setupPortableDir;
    private deployEA;
    private compileEA;
    /** Find the MQL5/Include folder in the MT5 data directory (%APPDATA%/MetaQuotes/Terminal/<hash>/). */
<<<<<<< Updated upstream
=======
    private findMt5DataDir;
>>>>>>> Stashed changes
    private findMt5DataInclude;
    private waitForHealth;
    private checkAllHealth;
}
