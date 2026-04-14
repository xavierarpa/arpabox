import { Component, ChangeDetectionStrategy, inject, signal, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { ApiService, BacktestRun } from '../../core/api.service';

@Component({
  selector: 'app-logs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, MatCardModule, MatIconModule, MatButtonModule, MatProgressBarModule],
  template: `
    <h1>Logs</h1>

    @if (loading()) {
      <mat-progress-bar mode="indeterminate" />
    }

    @if (error(); as err) {
      <div class="error-msg">
        <mat-icon>error</mat-icon> {{ err }}
      </div>
    }

    @if (!loading() && runs().length === 0) {
      <mat-card>
        <mat-card-content>
          <p class="placeholder">
            <mat-icon>folder_open</mat-icon>
            No backtest runs found.
          </p>
        </mat-card-content>
      </mat-card>
    }

    @if (runs().length > 0) {
      <div class="runs-list">
        @for (run of runs(); track run.id) {
          <mat-card class="run-card">
            <mat-card-header>
              <mat-icon mat-card-avatar>assessment</mat-icon>
              <mat-card-title>{{ run.id }}</mat-card-title>
              <mat-card-subtitle>{{ run.platform }}</mat-card-subtitle>
            </mat-card-header>
            <mat-card-content>
              @if (run.summary; as s) {
                <div class="run-stats">
                  <span>{{ s.metrics.total_trades }} trades</span>
                  <span>WR: {{ (s.metrics.win_rate * 100).toFixed(1) }}%</span>
                  <span [class]="s.metrics.net_pnl >= 0 ? 'text-profit' : 'text-loss'">
                    P&L: {{ s.metrics.net_pnl >= 0 ? '+' : '' }}{{ s.metrics.net_pnl.toFixed(2) }}
                  </span>
                </div>
              }
            </mat-card-content>
            <mat-card-actions>
              <a mat-button [routerLink]="['/logs', run.platform, run.id, 'report']">
                <mat-icon>bar_chart</mat-icon>
                Report
              </a>
              <a mat-button [routerLink]="['/logs', run.platform, run.id, 'tradeviewer']">
                <mat-icon>candlestick_chart</mat-icon>
                Trade Viewer
              </a>
            </mat-card-actions>
          </mat-card>
        }
      </div>
    }
  `,
  styles: `
    :host { display: block; }
    h1 { margin: 0 0 24px; font-size: 24px; font-weight: 600; }
    .placeholder {
      color: var(--ab-text-secondary);
      display: flex; flex-direction: column; align-items: center;
      gap: 12px; padding: 32px; text-align: center;
      mat-icon { font-size: 48px; width: 48px; height: 48px; color: var(--ab-inactive); }
    }
    .error-msg {
      display: flex; align-items: center; gap: 8px;
      color: var(--ab-loss); margin-bottom: 16px;
    }
    .runs-list {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
      gap: 16px;
    }
    .run-card {
      mat-icon[mat-card-avatar] {
        font-size: 32px; width: 32px; height: 32px;
        color: var(--ab-accent);
      }
    }
    .run-stats {
      display: flex; gap: 16px;
      font-family: var(--ab-font-mono);
      font-size: 13px;
      color: var(--ab-text-secondary);
    }
  `,
})
export class LogsComponent implements OnInit {
  private api = inject(ApiService);

  protected loading = signal(true);
  protected error = signal<string | null>(null);
  protected runs = signal<BacktestRun[]>([]);

  ngOnInit(): void {
    this.api.getBacktests().subscribe({
      next: runs => {
        this.runs.set(runs);
        this.loading.set(false);
      },
      error: err => {
        this.error.set(err.message || 'Failed to load backtest runs');
        this.loading.set(false);
      },
    });
  }
}
