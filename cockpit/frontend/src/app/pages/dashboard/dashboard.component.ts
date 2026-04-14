import { Component, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';

@Component({
  selector: 'app-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, MatCardModule, MatIconModule, MatButtonModule],
  template: `
    <h1>Dashboard</h1>

    <!-- Quick Actions -->
    <section class="quick-actions">
      <a mat-stroked-button routerLink="/backtest" class="action-card">
        <mat-icon>science</mat-icon>
        <span>New Backtest</span>
      </a>
      <a mat-stroked-button routerLink="/tools" class="action-card">
        <mat-icon>build</mat-icon>
        <span>Pine Tools</span>
      </a>
      <a mat-stroked-button routerLink="/config" class="action-card">
        <mat-icon>settings</mat-icon>
        <span>Edit Config</span>
      </a>
    </section>

    <!-- System Status -->
    <mat-card class="status-card">
      <mat-card-header>
        <mat-card-title>System Status</mat-card-title>
      </mat-card-header>
      <mat-card-content>
        <div class="status-grid">
          <div class="status-item">
            <span class="status-label">Backend</span>
            <span class="status-dot connected"></span>
            <span>Connected</span>
          </div>
          <div class="status-item">
            <span class="status-label">Config</span>
            <span>arpabox.toml loaded</span>
          </div>
        </div>
      </mat-card-content>
    </mat-card>

    <!-- Recent Backtests placeholder -->
    <mat-card class="recent-card">
      <mat-card-header>
        <mat-card-title>Recent Backtests</mat-card-title>
      </mat-card-header>
      <mat-card-content>
        <p class="empty-state">No backtests yet. <a routerLink="/backtest">Run your first backtest →</a></p>
      </mat-card-content>
    </mat-card>
  `,
  styles: `
    :host { display: block; }
    h1 { margin: 0 0 24px; font-size: 24px; font-weight: 600; }

    .quick-actions {
      display: flex; gap: 12px; margin-bottom: 24px;
      .action-card {
        display: flex; align-items: center; gap: 8px;
        padding: 12px 20px; font-size: 14px;
      }
    }
    .status-card, .recent-card { margin-bottom: 16px; }
    .status-grid { display: flex; gap: 32px; padding: 8px 0; }
    .status-item { display: flex; align-items: center; gap: 8px; font-size: 14px; }
    .status-label { color: var(--ab-text-secondary); min-width: 64px; }
    .status-dot {
      width: 8px; height: 8px; border-radius: 50%; display: inline-block;
      &.connected { background: var(--ab-profit); }
    }
    .empty-state {
      color: var(--ab-text-secondary); font-size: 14px;
      a { color: var(--ab-accent); text-decoration: none; }
    }
  `,
})
export class DashboardComponent {}
