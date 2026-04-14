import { Component, ChangeDetectionStrategy, input, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { DashboardRunEntry, PlatformStats } from '../models/dashboard.models';

@Component({
  selector: 'app-platform-overview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, MatCardModule, MatIconModule],
  template: `
    <div class="overview-grid">
      <!-- Platform cards -->
      @for (p of platformList(); track p.name) {
        <mat-card class="platform-card">
          <div class="platform-header">
            <mat-icon>{{ platformIcon(p.name) }}</mat-icon>
            <span class="platform-name">{{ p.name }}</span>
          </div>
          <div class="platform-stats">
            <div class="stat">
              <span class="stat-value">{{ p.stats.runs }}</span>
              <span class="stat-label">runs</span>
            </div>
            <div class="stat">
              <span class="stat-value">{{ p.stats.trades }}</span>
              <span class="stat-label">trades</span>
            </div>
            <div class="stat">
              <span class="stat-value" [class.text-profit]="p.stats.net_pnl >= 0" [class.text-loss]="p.stats.net_pnl < 0">
                {{ p.stats.net_pnl >= 0 ? '+' : '' }}{{ p.stats.net_pnl.toFixed(2) }}
              </span>
              <span class="stat-label">P&L</span>
            </div>
          </div>
        </mat-card>
      }

      <!-- Best run -->
      @if (bestRun(); as run) {
        <mat-card class="highlight-card best">
          <div class="highlight-header">
            <mat-icon>emoji_events</mat-icon>
            <span>Best Run</span>
          </div>
          <div class="highlight-body">
            <a [routerLink]="['/logs', run.platform, run.id, 'report']" class="run-link">{{ run.id }}</a>
            <span class="highlight-pnl text-profit">+{{ run.net_pnl.toFixed(2) }}</span>
            <span class="highlight-meta">{{ run.total_trades }} trades &middot; WR {{ (run.win_rate * 100).toFixed(1) }}% &middot; PF {{ run.profit_factor.toFixed(2) }}</span>
          </div>
        </mat-card>
      }

      <!-- Worst run -->
      @if (worstRun(); as run) {
        <mat-card class="highlight-card worst">
          <div class="highlight-header">
            <mat-icon>warning</mat-icon>
            <span>Worst Run</span>
          </div>
          <div class="highlight-body">
            <a [routerLink]="['/logs', run.platform, run.id, 'report']" class="run-link">{{ run.id }}</a>
            <span class="highlight-pnl text-loss">{{ run.net_pnl.toFixed(2) }}</span>
            <span class="highlight-meta">{{ run.total_trades }} trades &middot; WR {{ (run.win_rate * 100).toFixed(1) }}% &middot; PF {{ run.profit_factor.toFixed(2) }}</span>
          </div>
        </mat-card>
      }
    </div>
  `,
  styles: `
    .overview-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
      gap: 16px;
      margin-bottom: 24px;
    }
    .platform-card {
      padding: 20px;
    }
    .platform-header {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 16px;
      mat-icon { color: var(--ab-accent); }
      .platform-name {
        font-size: 16px;
        font-weight: 600;
        text-transform: capitalize;
      }
    }
    .platform-stats {
      display: flex;
      gap: 24px;
    }
    .stat {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .stat-value {
      font-size: 18px;
      font-weight: 700;
      font-family: var(--ab-font-mono);
    }
    .stat-label {
      font-size: 11px;
      color: var(--ab-text-secondary);
      text-transform: uppercase;
      letter-spacing: 0.3px;
    }
    .highlight-card {
      padding: 20px;
      &.best { border-left: 3px solid var(--ab-profit); }
      &.worst { border-left: 3px solid var(--ab-loss); }
    }
    .highlight-header {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 12px;
      font-weight: 600;
      .best & mat-icon { color: var(--ab-profit); }
      .worst & mat-icon { color: var(--ab-loss); }
    }
    .highlight-body {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .run-link {
      font-family: var(--ab-font-mono);
      font-size: 13px;
      color: var(--ab-accent);
      text-decoration: none;
      &:hover { text-decoration: underline; }
    }
    .highlight-pnl {
      font-size: 20px;
      font-weight: 700;
      font-family: var(--ab-font-mono);
    }
    .highlight-meta {
      font-size: 12px;
      color: var(--ab-text-secondary);
    }
    .text-profit { color: var(--ab-profit); }
    .text-loss { color: var(--ab-loss); }
  `,
})
export class PlatformOverviewComponent {
  platforms = input.required<Record<string, PlatformStats>>();
  bestRun = input<DashboardRunEntry | null>(null);
  worstRun = input<DashboardRunEntry | null>(null);

  protected platformList = computed(() => {
    const p = this.platforms();
    return Object.entries(p).map(([name, stats]) => ({ name, stats }));
  });

  protected platformIcon(name: string): string {
    const icons: Record<string, string> = {
      etoro: 'account_balance',
      metatrader5: 'show_chart',
      tradingview: 'monitoring',
    };
    return icons[name] ?? 'device_hub';
  }
}
