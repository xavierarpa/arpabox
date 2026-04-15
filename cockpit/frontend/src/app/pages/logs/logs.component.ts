import { Component, ChangeDetectionStrategy, inject, signal, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { ApiService, BacktestRun } from '../../core/api.service';

@Component({
  selector: 'app-logs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, FormsModule, MatCardModule, MatIconModule, MatButtonModule, MatProgressBarModule],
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
              @if (editingRun() === run.id) {
                <input
                  class="rename-input"
                  [ngModel]="renameDraft()"
                  (ngModelChange)="renameDraft.set($event)"
                  (keydown.enter)="confirmRename(run)"
                  (keydown.escape)="cancelRename()"
                  (blur)="confirmRename(run)"
                  autofocus
                />
              } @else {
                <ng-container matCardTitle>
                  <span>{{ run.id }}</span>
                  <button mat-icon-button class="rename-btn" (click)="startRename(run); $event.stopPropagation()">
                    <mat-icon>edit</mat-icon>
                  </button>
                </ng-container>
              }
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
      .rename-btn {
        --mdc-icon-button-icon-size: 16px;
        width: 28px; height: 28px;
        opacity: 0.4;
        &:hover { opacity: 1; }
      }
      .rename-input {
        background: transparent;
        border: 1px solid var(--ab-accent);
        border-radius: 4px;
        color: var(--ab-text-primary);
        font: inherit;
        font-size: 14px;
        padding: 2px 6px;
        outline: none;
        width: 100%;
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
  protected editingRun = signal<string | null>(null);
  protected renameDraft = signal('');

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

  protected startRename(run: BacktestRun): void {
    this.editingRun.set(run.id);
    this.renameDraft.set(run.id);
  }

  protected cancelRename(): void {
    this.editingRun.set(null);
  }

  protected confirmRename(run: BacktestRun): void {
    const newName = this.renameDraft().trim();
    if (!newName || newName === run.id) {
      this.cancelRename();
      return;
    }
    this.api.renameBacktest(run.platform, run.id, newName).subscribe({
      next: ({ id }) => {
        this.runs.update(rs =>
          rs.map(r => r.id === run.id ? { ...r, id } : r),
        );
        this.editingRun.set(null);
      },
      error: err => {
        this.error.set(err.error?.detail || 'Rename failed');
        this.editingRun.set(null);
      },
    });
  }
}
