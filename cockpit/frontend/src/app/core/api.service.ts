import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { BacktestSummary, BacktestTrade } from '../shared/models/backtest.models';
import { TradeViewerSymbolData } from '../pages/logs/trade-viewer/models/trade-viewer.models';
import { DashboardSummary } from '../pages/dashboard/models/dashboard.models';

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
  target?: string;
}

export interface ToolRunResponse {
  exit_code: number;
  stdout: string;
  stderr: string;
}

export interface BacktestRun {
  id: string;
  platform: string;
  path: string;
  has_tradeviewer: boolean;
  has_report: boolean;
  summary: BacktestSummary | null;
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

  getConfigRaw(): Observable<string> {
    return this.http.get(`${this.base}/config/raw`, { responseType: 'text' });
  }

  saveConfigRaw(content: string): Observable<Record<string, unknown>> {
    return this.http.put<Record<string, unknown>>(`${this.base}/config/raw`, content, {
      headers: { 'Content-Type': 'text/plain' },
    });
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

  getBacktestSymbols(platform: string, runId: string): Observable<string[]> {
    return this.http.get<string[]>(
      `${this.base}/logs/backtests/${platform}/${runId}/symbols`,
    );
  }

  getTradeViewerData(platform: string, runId: string, symbol: string): Observable<TradeViewerSymbolData> {
    return this.http.get<TradeViewerSymbolData>(
      `${this.base}/logs/backtests/${platform}/${runId}/tradeviewer/${encodeURIComponent(symbol)}`,
    );
  }

  // --- Tools ---

  getTools(): Observable<ToolInfo[]> {
    return this.http.get<ToolInfo[]>(`${this.base}/tools`);
  }

  getPineFiles(): Observable<string[]> {
    return this.http.get<string[]>(`${this.base}/tools/pine-files`);
  }

  runTool(req: ToolRunRequest): Observable<ToolRunResponse> {
    return this.http.post<ToolRunResponse>(`${this.base}/tools/run`, req);
  }
}
