import type { AccountInfoResponse } from './types.js';
export declare function mt5AccountEnvironment(tradeMode: unknown): 'demo' | 'real' | 'contest' | 'unknown';
/** Shared by the account-info UI and autonomous execution preflight. */
export declare function mt5AutomationBlockReason(info: AccountInfoResponse, verifyClock?: boolean): string | undefined;
