import type { AccountInfoResponse } from './types.js';

export function mt5AccountEnvironment(tradeMode: unknown): 'demo' | 'real' | 'contest' | 'unknown' {
  if (tradeMode === 0) return 'demo';
  if (tradeMode === 1) return 'contest';
  if (tradeMode === 2) return 'real';
  return 'unknown';
}

/** Shared by the account-info UI and autonomous execution preflight. */
export function mt5AutomationBlockReason(info: AccountInfoResponse, verifyClock = true): string | undefined {
  const environment = mt5AccountEnvironment(info.trade_mode);
  if (environment !== 'demo' && environment !== 'real') {
    return 'Broker account environment cannot be verified as demo or real';
  }
  if (info.operate_protocol !== 2) {
    return 'Bridge upgrade required: Operate protocol v2 (owned writes, partial closes and contract/fill metadata)';
  }
  if (info.margin_mode !== 2) {
    return 'Autonomous Operate requires a hedging account; netting cannot isolate ownership';
  }
  if (![info.trade_allowed, info.trade_expert, info.terminal_trade_allowed, info.mql_trade_allowed].every(v => v === true)) {
    return 'Account, terminal or EA algorithmic trading is disabled';
  }
  if (verifyClock && (!Number.isFinite(info.server_time) || !Number.isFinite(info.utc_time) ||
      Math.abs(info.utc_time! * 1000 - Date.now()) > 30_000 || Math.abs(info.server_time! - info.utc_time!) > 5)) {
    return 'Current UTC broker timestamps are required; historical broker timezone/DST conversion is not available';
  }
  return undefined;
}
