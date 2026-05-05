/**
 * Account loader for the Operate engine.
 *
 * The accounts API in `api/accounts.ts` keeps its loader internal. To avoid
 * duplicating the (large) TOML-merge logic we re-use `loadMergedWorkspaceConfig`
 * directly here. The runner only needs platform, environment, label, enabled
 * flag, and credentials.
 */
export interface OperateAccount {
    id: string;
    platform: 'etoro' | 'mt5';
    label: string;
    environment: 'demo' | 'real' | string;
    enabled: boolean;
    /** When true, an external EA is trading on this terminal; refuse Operate. */
    externalEaActive: boolean;
    credentials: Record<string, string>;
}
export declare function loadAccount(accountId: string): OperateAccount | null;
