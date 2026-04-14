import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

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
  run_id: string;
  platform: string;
  timestamp: string;
  timeframe: string;
  symbols: string[];
  total_trades: number;
  win_rate: number | null;
}

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api';

  health(): Observable<HealthResponse> {
    return this.http.get<HealthResponse>(`${this.base}/health`);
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

  getBacktestSummary(platform: string, runId: string): Observable<Record<string, unknown>> {
    return this.http.get<Record<string, unknown>>(
      `${this.base}/logs/backtests/${platform}/${runId}/summary`,
    );
  }

  getBacktestReport(platform: string, runId: string): Observable<Record<string, unknown>> {
    return this.http.get<Record<string, unknown>>(
      `${this.base}/logs/backtests/${platform}/${runId}/report`,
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
