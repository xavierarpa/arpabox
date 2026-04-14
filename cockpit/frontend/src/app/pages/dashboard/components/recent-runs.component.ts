import { Component, ChangeDetectionStrategy, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { DashboardRunEntry } from '../models/dashboard.models';

@Component({
  selector: 'app-recent-runs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, MatCardModule, MatIconModule, MatButtonModule],
  template: `
    <mat-card>
      <mat-card-header>
        <mat-card-title>Recent Backtests</mat-card-title>
        <a mat-button routerLink="/logs" class="header-link">
          View All <mat-icon>arrow_forward</mat-icon>
        </a>
      </mat-card-header>
      <mat-card-content>
        @if (runs().length === 0) {
          <p class="empty">No backtests yet. <a routerLink="/backtest">Run your first backtest →</a></p>
        } @else {
          <div class="runs-table">
            <div class="row header">
              <span class="col-id">Run</span>
              <span class="col-plat">Platform</span>
              <span class="col-trades">Trades</span>
              <span class="col-wr">Win Rate</span>
              <span class="col-pnl">P&L</span>
              <span class="col-pf">PF</span>
              <span class="col-actions"></span>
            </div>
            @for (run of runs(); track run.id) {
              <div class="row">
                <span class="col-id mono">{{ run.id }}</span>
                <span class="col-plat">{{ run.platform }}</span>
                <span class="col-trades mono">{{ run.total_trades }}</span>
                <span class="col-wr mono" [class.text-profit]="run.win_rate >= 0.5" [class.text-loss]="run.win_rate < 0.5">
                  {{ (run.win_rate * 100).toFixed(1) }}%
                </span>
                <span class="col-pnl mono" [class.text-profit]="run.net_pnl >= 0" [class.text-loss]="run.net_pnl < 0">
                  {{ run.net_pnl >= 0 ? '+' : '' }}{{ run.net_pnl.toFixed(2) }}
                </span>
                <span class="col-pf mono">{{ run.profit_factor.toFixed(2) }}</span>
                <span class="col-actions">
                  <a mat-icon-button [routerLink]="['/logs', run.platform, run.id, 'report']" matTooltip="Report">
                    <mat-icon>bar_chart</mat-icon>
                  </a>
                  <a mat-icon-button [routerLink]="['/logs', run.platform, run.id, 'tradeviewer']" matTooltip="Trade Viewer">
                    <mat-icon>candlestick_chart</mat-icon>
                  </a>
                </span>
              </div>
            }
          </div>
        }
      </mat-card-content>
    </mat-card>
  `,
  styles: `
    mat-card-header {
      display: flex;
      align-items: center;
      .header-link {
        margin-left: auto;
        font-size: 13px;
        mat-icon { font-size: 16px; width: 16px; height: 16px; vertical-align: middle; }
      }
    }
    .empty {
      color: var(--ab-text-secondary);
      padding: 24px 0;
      text-align: center;
      a { color: var(--ab-accent); text-decoration: none; }
    }
    .runs-table {
      overflow-x: auto;
    }
    .row {
      display: grid;
      grid-template-columns: 2fr 1fr 0.7fr 0.7fr 1fr 0.6fr 80px;
      gap: 8px;
      align-items: center;
      padding: 10px 4px;
      border-bottom: 1px solid var(--ab-border);
      font-size: 13px;
      &.header {
        font-size: 11px;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        color: var(--ab-text-secondary);
        border-bottom: 2px solid var(--ab-border);
        padding-bottom: 8px;
      }
      &:last-child { border-bottom: none; }
    }
    .mono { font-family: var(--ab-font-mono); }
    .text-profit { color: var(--ab-profit); }
    .text-loss { color: var(--ab-loss); }
    .col-actions {
      display: flex;
      gap: 0;
      mat-icon { font-size: 18px; width: 18px; height: 18px; }
    }
  `,
})
export class RecentRunsComponent {
  runs = input.required<DashboardRunEntry[]>();
}
