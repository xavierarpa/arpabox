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
    remove(accountId: string, options?: {
        deletePortable?: boolean;
    }): Promise<void>;
    getInstance(accountId: string): TerminalInstance | undefined;
    getPortableDir(accountId: string): string;
    getUrl(accountId: string): string;
    getAllInstances(): TerminalInstance[];
    startHealthMonitor(): void;
    stopHealthMonitor(): void;
    shutdown(): Promise<void>;
    private requireInstance;
    private stripIniStartup;
    /** Strip [StartUp] from a portable's bridge.ini (public — called on auto-register). */
    cleanIniStartup(accountId: string): Promise<void>;
    private killPortableProcess;
    private allocatePort;
    private setupPortableDir;
    private deployEA;
    private compileEA;
    /** Find the MT5 data directory under %APPDATA%/MetaQuotes/Terminal/<hash>/. */
    private findMt5DataDir;
    private findMt5DataInclude;
    private waitForHealth;
    private checkAllHealth;
}
