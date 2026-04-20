export interface AutoConnectResult {
    ok: boolean;
    method: 'detected' | 'provisioned' | 'failed';
    port?: number;
    detail: string;
}
/**
 * Try to auto-connect an MT5 account:
 *   1. Scan ports for a matching running EA
 *   2. If not found, provision + launch a portable terminal
 */
export declare function autoConnect(accountId: string, login: number, server: string, password?: string): Promise<AutoConnectResult>;
