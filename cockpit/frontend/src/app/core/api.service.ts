import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { BacktestSummary, BacktestTrade, Candle, InstrumentSummary } from '../shared/models/backtest.models';
import { TradeViewerSymbolData, PineArtifacts } from '../pages/logs/trade-viewer/models/trade-viewer.models';
import { DashboardSummary } from '../pages/dashboard/models/dashboard.models';
import {
  AccountEntry,
  AccountTestResult,
  AccountInfoResponse,
  CloseAccountPositionResponse,
  CloseAllAccountPositionsResponse,
  EtoroClosedTradesResponse,
  ManualTradeConfigResponse,
  ManualTradeQuoteResponse,
  ManualTradeSubmitRequest,
  ManualTradeSubmitResponse,
} from '../pages/accounts/models/account.models';
import { PineFileInfo, PineDetail, PineInputUpdateRequest } from '../pages/pines/models/pine.models';
import {
  SimulatorConfigResponse,
  SimulatorRunRequest,
  SimulatorRunResponse,
} from '../pages/simulator/models/simulator.models';

export interface HealthResponse {
  status: string;
  version: string;
}

export interface ToolInfo {
  id: string;
  label: string;
  description: string;
}

export interface ToolRunRequest {
  tool: string;
  file?: string;
  files?: string[];
  output_file?: string;
  subfolder?: string;
  target?: string;
  params?: Record<string, string>;
}

export interface ToolRunResponse {
  exit_code: number;
  stdout: string;
  stderr: string;
}

export interface EnvCheckItem {
  name: string;
  status: 'ok' | 'warn' | 'error';
  detail: string;
}

export interface EnvCheckResult {
  node: EnvCheckItem;
  accounts: EnvCheckItem[];
}

export interface RunManifest {
  kind: 'run';
  schema_version: number;
  name: string;
  mode: string;
  source: string;
  symbol: string | null;
  generated_at: string;
  params: Record<string, unknown>;
  date_start?: string;
  date_end?: string;
}

export interface BacktestRun {
  id: string;
  platform: string;
  path: string;
  has_tradeviewer: boolean;
  has_report: boolean;
  summary: BacktestSummary | null;
  manifest: RunManifest | null;
  symbols: string[];
}

export interface BacktestConfigResponse {
  defaults: Record<string, unknown>;
  sources: { id: string; label: string; enabled: boolean }[];
  symbols: Record<string, { symbol: string; label: string; group: string }[]>;
  scripts: string[];
  timeframes: string[];
  sessions: { value: string; label: string }[];
  range_capabilities: Record<string, string[]>;
  range_periods: string[];
}

export interface BacktestRunRequest {
  source: string;
  symbols: string[];
  strategy: string;
  period: string;
  range_mode: string;
  count: number;
  range_period: string;
  range_start: string;
  range_end: string;
  capital: number;
  risk_pct: number;
  max_trades: number;
  session: string;
  use_cache: boolean;
}

export interface BacktestRunResponse {
  exit_code: number;
  stdout: string;
  stderr: string;
  /** Run identifier (folder name under logs/<platform>/backtest/). Null if the runner never produced one. */
  runId?: string | null;
  /** Platform that owns the run folder (e.g. 'tradingview'). */
  platform?: string;
}

/** Response from the async `/backtest/run/start` endpoint. */
export interface BacktestStartResponse {
  runId: string;
  platform: string;
}

/** SSE event payloads emitted by `/backtest/run/<runId>/stream`. */
export type BacktestStreamEvent =
  | { type: 'log'; stream: 'stdout' | 'stderr'; line: string }
  | { type: 'progress'; current: number; total: number; symbol?: string }
  | { type: 'done'; exitCode: number; cancelled: boolean };

export interface AccountReportSaveResponse {
  ok: boolean;
  kind: 'account-report';
  platform: string;
  id: string;
  path: string;
  generatedAt: string;
}

export interface AccountReportManifest {
  kind: 'account-report';
  schema_version: number;
  platform: string;
  environment: string;
  account_id: string;
  account_label: string;
  generated_at: string;
  name: string;
  history_included: boolean;
  history_available: boolean | null;
  history_note: string | null;
  source: string;
}

export interface AccountReportSummary {
  equity: number;
  availableCash: number;
  totalInvested: number;
  unrealizedPnl: number;
  totalFees: number;
  positionCount: number;
  positions_without_sl: number;
  total_max_loss: number;
  max_loss_pct_of_equity: number;
  history_entries: number;
}

export interface AccountReportListEntry {
  id: string;
  platform: string;
  path: string;
  manifest: AccountReportManifest | null;
  summary: AccountReportSummary | null;
}

export interface AccountReportDetail {
  id: string;
  platform: string;
  manifest: AccountReportManifest | null;
  summary: AccountReportSummary | null;
  positions: Record<string, unknown>[];
  pendingOrders: Record<string, unknown>[];
  history: Record<string, unknown>[] | null;
  raw: Record<string, unknown> | null;
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api';

  health(): Observable<HealthResponse> {
    return this.http.get<HealthResponse>(`${this.base}/health`);
  }

  getDashboardSummary(): Observable<DashboardSummary> {
    return this.http.get<DashboardSummary>(`${this.base}/dashboard/summary`);
  }

  getConfig(): Observable<Record<string, unknown>> {
    return this.http.get<Record<string, unknown>>(`${this.base}/config`);
  }

  getConfigRaw(): Observable<{ content: string }> {
    return this.http.get<{ content: string }>(`${this.base}/config/raw`);
  }

  saveConfigRaw(content: string): Observable<{ status: string }> {
    return this.http.put<{ status: string }>(`${this.base}/config/raw`, { content });
  }

  getEnvCheck(): Observable<EnvCheckResult> {
    return this.http.get<EnvCheckResult>(`${this.base}/config/env-check`);
  }

  getBacktests(): Observable<BacktestRun[]> {
    return this.http.get<BacktestRun[]>(`${this.base}/logs/backtests`);
  }

  getBacktestSummary(platform: string, runId: string): Observable<BacktestSummary> {
    return this.http.get<BacktestSummary>(
      `${this.base}/logs/backtests/${platform}/${runId}/summary`,
    );
  }

  getBacktestReport(platform: string, runId: string): Observable<Record<string, unknown>> {
    return this.http.get<Record<string, unknown>>(
      `${this.base}/logs/backtests/${platform}/${runId}/report`,
    );
  }

  getBacktestTrades(platform: string, runId: string): Observable<BacktestTrade[]> {
    return this.http.get<BacktestTrade[]>(
      `${this.base}/logs/backtests/${platform}/${runId}/trades`,
    );
  }

  getAllCandles(platform: string, runId: string): Observable<Record<string, Candle[]>> {
    return this.http.get<Record<string, Candle[]>>(
      `${this.base}/logs/backtests/${platform}/${runId}/all-candles`,
    );
  }

  getBacktestSymbols(platform: string, runId: string): Observable<string[]> {
    return this.http.get<string[]>(
      `${this.base}/logs/backtests/${platform}/${runId}/symbols`,
    );
  }

  getInstrumentSummaries(platform: string, runId: string): Observable<Record<string, InstrumentSummary>> {
    return this.http.get<Record<string, InstrumentSummary>>(
      `${this.base}/logs/backtests/${platform}/${runId}/instrument-summaries`,
    );
  }

  getTradeViewerData(platform: string, runId: string, symbol: string): Observable<TradeViewerSymbolData> {
    return this.http.get<TradeViewerSymbolData>(
      `${this.base}/logs/backtests/${platform}/${runId}/tradeviewer/${encodeURIComponent(symbol)}`,
    );
  }

  renameBacktest(platform: string, runId: string, newName: string): Observable<{ id: string }> {
    return this.http.patch<{ id: string }>(
      `${this.base}/logs/backtests/${platform}/${runId}/rename`,
      { new_name: newName },
    );
  }

  deleteBacktest(platform: string, runId: string): Observable<{ status: string }> {
    return this.http.delete<{ status: string }>(
      `${this.base}/logs/backtests/${platform}/${runId}`,
    );
  }

  deleteAllBacktests(): Observable<{ deleted: number }> {
    return this.http.delete<{ deleted: number }>(`${this.base}/logs/backtests`);
  }

  getIndicatorConfig(platform: string, runId: string, symbol: string): Observable<Record<string, unknown> | null> {
    return this.http.get<Record<string, unknown> | null>(
      `${this.base}/logs/backtests/${platform}/${runId}/${encodeURIComponent(symbol)}/indicator`,
    );
  }

  saveIndicatorConfig(
    platform: string, runId: string, symbol: string,
    pine: string, inputs: Record<string, unknown>, artifacts: PineArtifacts,
  ): Observable<{ status: string }> {
    return this.http.post<{ status: string }>(
      `${this.base}/logs/backtests/${platform}/${runId}/${encodeURIComponent(symbol)}/indicator`,
      { pine, inputs, artifacts },
    );
  }

  deleteIndicatorConfig(platform: string, runId: string, symbol: string): Observable<{ status: string }> {
    return this.http.delete<{ status: string }>(
      `${this.base}/logs/backtests/${platform}/${runId}/${encodeURIComponent(symbol)}/indicator`,
    );
  }

  // --- Tools ---

  getTools(): Observable<ToolInfo[]> {
    return this.http.get<ToolInfo[]>(`${this.base}/tools`);
  }

  getPineFiles(): Observable<string[]> {
    return this.http.get<string[]>(`${this.base}/tools/pine-files`);
  }

  getMergeFiles(): Observable<{ sources: Array<{ file: string; type: string }>; outputs: Array<{ file: string; type: string }> }> {
    return this.http.get<{ sources: Array<{ file: string; type: string }>; outputs: Array<{ file: string; type: string }> }>(`${this.base}/tools/pine-merge-files`);
  }

  runTool(req: ToolRunRequest): Observable<ToolRunResponse> {
    return this.http.post<ToolRunResponse>(`${this.base}/tools/run`, req);
  }

  getMt5Status(): Observable<{ running: boolean; exeFound: boolean }> {
    return this.http.get<{ running: boolean; exeFound: boolean }>(`${this.base}/tools/mt5-status`);
  }

  // --- Accounts ---

  getAccounts(): Observable<AccountEntry[]> {
    return this.http.get<AccountEntry[]>(`${this.base}/accounts`);
  }

  getAccount(id: string): Observable<AccountEntry> {
    return this.http.get<AccountEntry>(`${this.base}/accounts/raw/${id}`);
  }

  createAccount(entry: Omit<AccountEntry, 'id'>): Observable<AccountEntry> {
    return this.http.post<AccountEntry>(`${this.base}/accounts`, entry);
  }

  saveAccount(id: string, entry: Partial<AccountEntry>): Observable<{ status: string }> {
    return this.http.put<{ status: string }>(`${this.base}/accounts/${id}`, entry);
  }

  deleteAccount(id: string): Observable<{ status: string }> {
    return this.http.delete<{ status: string }>(`${this.base}/accounts/${id}`);
  }

  testAccount(id: string): Observable<AccountTestResult> {
    return this.http.post<AccountTestResult>(`${this.base}/accounts/${id}/test`, {});
  }

  getAccountInfo(id: string): Observable<AccountInfoResponse> {
    return this.http.get<AccountInfoResponse>(`${this.base}/accounts/${id}/info`);
  }

  closeAccountPosition(id: string, ticket: number, unitsToDeduct?: number): Observable<CloseAccountPositionResponse> {
    return this.http.post<CloseAccountPositionResponse>(`${this.base}/accounts/${id}/close-position`, { ticket, unitsToDeduct });
  }

  closeAllAccountPositions(id: string): Observable<CloseAllAccountPositionsResponse> {
    return this.http.post<CloseAllAccountPositionsResponse>(`${this.base}/accounts/${id}/close-all`, {});
  }

  cancelAccountOrder(id: string, orderId: number): Observable<{ ok: boolean }> {
    return this.http.post<{ ok: boolean }>(`${this.base}/accounts/${id}/cancel-order`, { orderId });
  }

  getEtoroClosedTrades(id: string): Observable<EtoroClosedTradesResponse> {
    return this.http.get<EtoroClosedTradesResponse>(`${this.base}/accounts/${id}/closed-trades`);
  }

  getManualTradeConfig(id: string): Observable<ManualTradeConfigResponse> {
    return this.http.get<ManualTradeConfigResponse>(`${this.base}/accounts/${id}/manual-trade/config`);
  }

  getManualTradeQuote(id: string, params: { symbol?: string; instrumentId?: number }): Observable<ManualTradeQuoteResponse> {
    const search = new URLSearchParams();
    if (params.symbol) search.set('symbol', params.symbol);
    if (params.instrumentId != null) search.set('instrumentId', String(params.instrumentId));
    return this.http.get<ManualTradeQuoteResponse>(`${this.base}/accounts/${id}/manual-trade/quote?${search.toString()}`);
  }

  submitManualTrade(id: string, payload: ManualTradeSubmitRequest): Observable<ManualTradeSubmitResponse> {
    return this.http.post<ManualTradeSubmitResponse>(`${this.base}/accounts/${id}/manual-trade`, payload);
  }

  // --- Account Reports ---

  saveAccountReport(
    id: string,
    options: { name?: string; includeHistory?: boolean; maxHistoryItems?: number; historyDays?: number } = {},
  ): Observable<AccountReportSaveResponse> {
    return this.http.post<AccountReportSaveResponse>(
      `${this.base}/accounts/${id}/report/save`,
      options,
    );
  }

  getAccountReports(): Observable<AccountReportListEntry[]> {
    return this.http.get<AccountReportListEntry[]>(`${this.base}/logs/account-reports`);
  }

  getAccountReport(platform: string, reportId: string): Observable<AccountReportDetail> {
    return this.http.get<AccountReportDetail>(
      `${this.base}/logs/account-reports/${platform}/${reportId}`,
    );
  }

  deleteAccountReport(platform: string, reportId: string): Observable<{ status: string }> {
    return this.http.delete<{ status: string }>(
      `${this.base}/logs/account-reports/${platform}/${reportId}`,
    );
  }

  renameAccountReport(platform: string, reportId: string, newName: string): Observable<{ id: string }> {
    return this.http.patch<{ id: string }>(
      `${this.base}/logs/account-reports/${platform}/${reportId}/rename`,
      { new_name: newName },
    );
  }

  // --- Backtest Config & Run ---

  getBacktestConfig(): Observable<BacktestConfigResponse> {
    return this.http.get<BacktestConfigResponse>(`${this.base}/backtest/config`);
  }

  runBacktest(req: BacktestRunRequest): Observable<BacktestRunResponse> {
    return this.http.post<BacktestRunResponse>(`${this.base}/backtest/run`, req);
  }

  /**
   * Start a backtest asynchronously. Returns immediately with the runId; the
   * caller should subscribe to `/backtest/run/<runId>/stream` (SSE) for
   * progress, log lines, and the `done` event.
   */
  startBacktest(req: BacktestRunRequest): Observable<BacktestStartResponse> {
    return this.http.post<BacktestStartResponse>(`${this.base}/backtest/run/start`, req);
  }

  /** Build the SSE URL for an in-flight backtest run. */
  backtestStreamUrl(runId: string): string {
    return `${this.base}/backtest/run/${encodeURIComponent(runId)}/stream`;
  }

  cancelBacktest(runId: string): Observable<{ ok: boolean; alreadyExited?: boolean }> {
    return this.http.post<{ ok: boolean; alreadyExited?: boolean }>(
      `${this.base}/backtest/run/${encodeURIComponent(runId)}/cancel`, {},
    );
  }

  // --- Pines ---

  getPines(): Observable<PineFileInfo[]> {
    return this.http.get<PineFileInfo[]>(`${this.base}/pines`);
  }

  getPine(pinePath: string): Observable<PineDetail> {
    const encoded = pinePath.split('/').map(encodeURIComponent).join('/');
    return this.http.get<PineDetail>(`${this.base}/pines/${encoded}`);
  }

  updatePineInputs(pinePath: string, inputs: PineInputUpdateRequest): Observable<PineDetail> {
    const encoded = pinePath.split('/').map(encodeURIComponent).join('/');
    return this.http.put<PineDetail>(
      `${this.base}/pines/${encoded}/inputs`,
      inputs,
    );
  }

  getPineJs(pinePath: string): Observable<string> {
    const encoded = pinePath.split('/').map(encodeURIComponent).join('/');
    return this.http.get(`${this.base}/pines/js/${encoded}`, { responseType: 'text' });
  }

  // --- Simulator ---

  getSimulatorConfig(): Observable<SimulatorConfigResponse> {
    return this.http.get<SimulatorConfigResponse>(`${this.base}/simulator/config`);
  }

  runSimulator(req: SimulatorRunRequest): Observable<SimulatorRunResponse> {
    return this.http.post<SimulatorRunResponse>(`${this.base}/simulator/run`, req);
  }

  saveSimulatorReport(body: {
    name: string;
    source?: string;
    mode?: string;
    symbol: string;
    timeframe?: string;
    count?: number;
    strategy?: string;
    strategy_inputs?: Record<string, unknown>;
    candles: unknown[];
    trades: unknown[];
    summary: unknown;
    capital: number;
  }): Observable<{ platform: string; run_id: string }> {
    return this.http.post<{ platform: string; run_id: string }>(
      `${this.base}/simulator/save-report`, body,
    );
  }
}
